package main

import (
	"errors"
	"net/http"
	"regexp"
	"sort"
	"strings"
)

// Internal messages shown as sticky notes (9.18.0).
// "msgs": one document per message: from (user id), fromName, to (user ids) or all, text,
// colour, attachments, at. Only the sender and the people it is addressed to see it, the
// administrator included. "msgacks": "<msg id>~<user id>" when a recipient marks a note done
// (the sender sees who has), and "pref~<user id>" with the name a user signs notes with.

func msgTo(d map[string]any) []string {
	out := []string{}
	if a, ok := d["to"].([]any); ok {
		for _, v := range a {
			if s, ok := v.(string); ok {
				out = append(out, s)
			}
		}
	}
	return out
}

func msgFor(u *User, d map[string]any) bool {
	if str(d, "from") == u.ID {
		return true
	}
	if b, _ := d["all"].(bool); b {
		return true
	}
	for _, t := range msgTo(d) {
		if t == u.ID {
			return true
		}
	}
	return false
}

func msgVisible(u *User, col, id string, d *Doc) bool {
	if d.Deleted || d.Data == nil {
		return true
	}
	if col == "msgs" {
		return msgFor(u, d.Data)
	}
	return str(d.Data, "uid") == u.ID || str(d.Data, "from") == u.ID
}

func msgWriteLocked(u *User, op, col, id string, ex, nd map[string]any) (map[string]any, error) {
	if col == "msgs" {
		if op == "delete" {
			if str(ex, "from") != u.ID && !isAdmin(u) {
				return nil, errors.New("Only the sender can take back a message.")
			}
			return nd, nil
		}
		if ex != nil {
			// the sender may only take it back (recall)
			if str(ex, "from") != u.ID {
				return nil, errors.New("A message can't be changed once sent.")
			}
			out := shallowCopy(ex)
			if b, ok := nd["recalled"].(bool); ok {
				out["recalled"] = b
			}
			return out, nil
		}
		text := strings.TrimSpace(str(nd, "text"))
		files, _ := nd["files"].([]any)
		if text == "" && len(files) == 0 {
			return nil, errors.New("Write the message.")
		}
		if len([]rune(text)) > 4000 {
			return nil, errors.New("The message is too long (4000 letters at most).")
		}
		all, _ := nd["all"].(bool)
		to := []any{}
		for _, t := range msgTo(nd) {
			if x := st.Users[t]; x != nil && x.Active && t != u.ID {
				to = append(to, t)
			}
		}
		if !all && len(to) == 0 {
			return nil, errors.New("Choose who gets the message.")
		}
		if len(files) > 8 {
			return nil, errors.New("Attach 8 files at most.")
		}
		for _, f := range files {
			m, _ := f.(map[string]any)
			if !fileIDRe.MatchString(str(m, "id")) {
				return nil, errors.New("An attachment was not uploaded properly. Attach it again.")
			}
		}
		name := strings.TrimSpace(str(nd, "fromName"))
		if name == "" || len([]rune(name)) > 60 {
			name = u.Name
		}
		out := map[string]any{"from": u.ID, "fromName": name, "fromUser": u.Name, "text": text, "to": to, "all": all,
			"files": files, "color": str(nd, "color"), "urgent": nd["urgent"] == true, "subjectColor": msgHex(str(nd, "subjectColor")), "textColor": msgHex(str(nd, "textColor")), "size": msgSize(str(nd, "size")), "subject": str(nd, "subject"), "at": nd["at"], "replyTo": str(nd, "replyTo")}
		if all {
			out["to"] = []any{}
		}
		// the project each receiver gets it for (one person may have charge of several)
		if tp, ok := nd["toProj"].(map[string]any); ok && !all {
			keep := map[string]any{}
			for _, t := range to {
				if l, ok := tp[t.(string)].([]any); ok {
					ids := []any{}
					for _, v := range l {
						if s, ok := v.(string); ok && idRe.MatchString(s) && len(ids) < 20 {
							ids = append(ids, s)
						}
					}
					if len(ids) > 0 {
						keep[t.(string)] = ids
					}
				}
			}
			out["toProj"] = keep
			if pn, ok := nd["projNames"].(map[string]any); ok { // code · name of those projects, shown on the note
				names := map[string]any{}
				for _, l := range keep {
					for _, id := range l.([]any) {
						if s, ok := pn[id.(string)].(string); ok && len(s) <= 120 {
							names[id.(string)] = s
						}
					}
				}
				out["projNames"] = names
			}
		}
		return out, nil
	}
	// msgacks
	if op == "delete" {
		if str(ex, "uid") != u.ID {
			return nil, errors.New("Not yours.")
		}
		return nd, nil
	}
	if strings.HasPrefix(id, "pref~") {
		if id != "pref~"+u.ID {
			return nil, errors.New("Not yours.")
		}
		name := strings.TrimSpace(str(nd, "name"))
		if len([]rune(name)) > 60 {
			return nil, errors.New("The name is too long.")
		}
		return map[string]any{"kind": "pref", "uid": u.ID, "name": name, "color": str(nd, "color"), "subjectColor": msgHex(str(nd, "subjectColor")), "textColor": msgHex(str(nd, "textColor")), "size": msgSize(str(nd, "size")), "at": nd["at"]}, nil
	}
	mid := str(nd, "msgId")
	if id != mid+"~"+u.ID {
		return nil, errors.New("Not yours.")
	}
	m := st.Cols["msgs"][mid]
	if m == nil || m.Deleted || (!msgFor(u, m.Data) && str(m.Data, "from") != u.ID) {
		return nil, errors.New("This message is not for you.")
	}
	return map[string]any{"kind": "ack", "msgId": mid, "uid": u.ID, "uname": u.Name, "from": str(m.Data, "from"), "at": nd["at"], "done": nd["done"] == true || nd["deleted"] == true, "deleted": nd["deleted"] == true}, nil
}

// the people a message can go to: every active login, with their site and designation
func hPeople(w http.ResponseWriter, r *http.Request, u *User) {
	mu.Lock()
	out := []map[string]any{}
	proj := func(id string) map[string]any { // code and name of a project, for people who can't see all projects
		if c := st.Cols["projects"]; c != nil && c[id] != nil && !c[id].Deleted {
			return map[string]any{"id": id, "code": str(c[id].Data, "code"), "name": str(c[id].Data, "name")}
		}
		return nil
	}
	for _, x := range st.Users {
		if !x.Active {
			continue
		}
		ps := []map[string]any{} // the projects he has charge of: his site, or the sites given to an HQ login
		ids := []string{}
		if x.Role == "site" {
			ids = append([]string{x.ProjectID}, x.Sites...) // his own site and the others he manages
		} else if x.Access != nil && !isAdmin(x) {
			ids = x.Access.Projects
		}
		for _, id := range ids {
			if p := proj(id); p != nil {
				ps = append(ps, p)
			}
		}
		des := x.Designation // else the role he was given (Purchase manager, Site manager …)
		if des == "" && x.Role == "hq" {
			if isAdmin(x) {
				des = "Administrator"
			} else if x.Access != nil {
				des = x.Access.Role
			}
		}
		if des == "" && x.Role == "site" {
			des = map[string]string{"pm": "Project manager", "dpm": "Deputy project manager", "store": "Storekeeper"}[x.SiteRole]
			if x.SiteHead && des == "" {
				des = "Project manager"
			}
			if des == "" {
				des = "Site engineer"
			}
		}
		out = append(out, map[string]any{"id": x.ID, "name": x.Name, "role": x.Role, "projectId": x.ProjectID, "designation": des, "siteRole": x.SiteRole, "projects": ps, "phone": x.Phone, "imprest": expHolderOK(x), "impSite": x.ImpSite, "viewer": isViewer(x)})
	}
	mu.Unlock()
	sort.Slice(out, func(i, j int) bool {
		return strings.ToLower(out[i]["name"].(string)) < strings.ToLower(out[j]["name"].(string))
	})
	ctl := false // 9.58.0: is anyone the expense controller? (until then the accountant checks expenses)
	mu.Lock()
	for _, x := range st.Users {
		if x.Active && x.Role == "hq" && x.Access != nil && !x.Access.Admin && !x.Access.Viewer {
			for _, p := range x.Access.Perms {
				ctl = ctl || p == "expense_control"
			}
		}
	}
	mu.Unlock()
	writeJSON(w, 200, map[string]any{"people": out, "expCtl": ctl})
}

// colours of the subject and the message text, and the size of the note (9.23.0)
var hexRe = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

func msgHex(s string) string {
	if hexRe.MatchString(s) {
		return s
	}
	return ""
}

func msgSize(s string) string {
	switch s {
	case "s", "m", "l", "xl":
		return s
	}
	return "l"
}

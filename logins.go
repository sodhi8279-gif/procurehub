package main

import (
	"errors"
	"net/http"
	"strings"
	"time"
)

// Logins of all sites on one page (9.19.0).
// The administrator (and HQ people with "logins_approve") see every login site-wise and
// can give logins the standard username PREFIX-NNN-R (NNN = project number, R = 1 project
// manager, 2 storekeeper, 3 site engineer). Passwords are never shown: they are kept only
// as a one-way hash. The login ID stays as HQ made it; the project manager proposes the
// name, designation and phone of the person using each login of his site ("loginreqs"),
// and an approver or the administrator approves it.

func loginApprover(u *User) bool {
	return u != nil && u.Role == "hq" && (isAdmin(u) || can(u, "logins_approve"))
}

func loginRow(x *User) map[string]any {
	return map[string]any{"id": x.ID, "username": x.Username, "name": x.Name, "role": x.Role, "projectId": x.ProjectID, "siteRole": x.SiteRole,
		"designation": x.Designation, "phone": x.Phone, "active": x.Active, "mustChange": x.MustChange, "lastLogin": x.LastLogin, "created": x.Created,
		"admin": isAdmin(x), "charges": x.Charges, "sites": x.Sites, "accessRole": func() string {
			if x.Access != nil {
				return x.Access.Role
			}
			return ""
		}()}
}

// GET: every login (approvers), or the logins of his own site (project manager)
func hLogins(w http.ResponseWriter, r *http.Request, u *User) {
	if !loginApprover(u) && !sitePM(u) {
		fail(w, 403, "Only the administrator, login approvers and project managers can see this.")
		return
	}
	mu.Lock()
	defer mu.Unlock()
	out := []map[string]any{}
	for _, x := range st.Users {
		if loginApprover(u) || (x.Role == "site" && x.ProjectID == u.ProjectID) {
			out = append(out, loginRow(x))
		}
	}
	writeJSON(w, 200, map[string]any{"logins": out})
}

// POST {renames:[{id,username}]}: give logins new usernames, all at once (administrator)
func hLoginsRename(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Renames []struct{ ID, Username string }
	}
	if !readJSON(w, r, &req, 1<<20) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	next := map[string]string{} // user id -> new username
	for _, x := range req.Renames {
		n := strings.ToLower(strings.TrimSpace(x.Username))
		if st.Users[x.ID] == nil {
			fail(w, 404, "A login in the list no longer exists. Reload the page.")
			return
		}
		if !usernameRe.MatchString(n) {
			fail(w, 400, "“"+x.Username+"” is not a valid username (3–40 letters, numbers, dots, dashes or underscores).")
			return
		}
		next[x.ID] = n
	}
	seen := map[string]string{}
	for id, x := range st.Users {
		n := x.Username
		if v, ok := next[id]; ok {
			n = v
		}
		if o, dup := seen[n]; dup {
			fail(w, 409, "Two logins would get the username “"+strings.ToUpper(n)+"” ("+st.Users[o].Name+" and "+x.Name+").")
			return
		}
		seen[n] = id
	}
	changed := 0
	for id, n := range next {
		if st.Users[id].Username != n {
			st.Users[id].Username = n
			changed++
		}
	}
	if changed > 0 {
		auditLocked(u, "update", "users", "usernames", map[string]any{"name": "Standard usernames"}, map[string]any{"username": changed})
		saveLocked()
	}
	writeJSON(w, 200, map[string]any{"ok": true, "changed": changed})
}

// a project manager's proposal for a login of his site
func loginReqCheck(u *User, op string, ex, nd map[string]any) (map[string]any, error) {
	if !sitePM(u) {
		return nil, errors.New("Only the project manager proposes the names of his site's logins.")
	}
	if op != "set" || ex != nil {
		return nil, errors.New("Send a new request instead.")
	}
	if str(nd, "kind") == "new" { // a new login for his site, made by HQ on approval
		name := strings.TrimSpace(str(nd, "name"))
		if name == "" || len([]rune(name)) > 60 {
			return nil, errors.New("Write the name of the person (60 letters at most).")
		}
		sr := str(nd, "siteRole")
		if sr != "" && sr != "pm" && sr != "dpm" && sr != "store" {
			return nil, errors.New("Choose what the login is for.")
		}
		des, ph := strings.TrimSpace(str(nd, "designation")), strings.TrimSpace(str(nd, "phone"))
		if len([]rune(des)) > 60 || len(ph) > 20 {
			return nil, errors.New("The designation or phone is too long.")
		}
		return map[string]any{"kind": "new", "projectId": u.ProjectID, "siteRole": sr, "name": name, "designation": des, "phone": ph,
			"note": strings.TrimSpace(str(nd, "note")), "status": "pending", "by": u.ID, "byName": u.Name, "at": time.Now().UnixMilli()}, nil
	}
	t := st.Users[str(nd, "userId")]
	if t == nil || t.Role != "site" || t.ProjectID != u.ProjectID {
		return nil, errors.New("You can only propose names for the logins of your own site.")
	}
	name := strings.TrimSpace(str(nd, "name"))
	if name == "" || len([]rune(name)) > 60 {
		return nil, errors.New("Write the name of the person (60 letters at most).")
	}
	des, ph := strings.TrimSpace(str(nd, "designation")), strings.TrimSpace(str(nd, "phone"))
	if len([]rune(des)) > 60 || len(ph) > 20 {
		return nil, errors.New("The designation or phone is too long.")
	}
	return map[string]any{"userId": t.ID, "username": t.Username, "projectId": u.ProjectID, "name": name, "designation": des, "phone": ph,
		"oldName": t.Name, "oldDesignation": t.Designation, "oldPhone": t.Phone, "note": strings.TrimSpace(str(nd, "note")),
		"status": "pending", "by": u.ID, "byName": u.Name, "at": time.Now().UnixMilli()}, nil
}

// POST {id, approve, note}: approve (the name goes onto the login) or reject
func hLoginDecide(w http.ResponseWriter, r *http.Request, u *User) {
	if !loginApprover(u) {
		fail(w, 403, "Only the administrator or a login approver can decide this.")
		return
	}
	var req struct {
		ID       string
		Approve  bool
		Note     string
		Username string // a new login: its username and temporary password
		Password string
	}
	if !readJSON(w, r, &req, 1<<14) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	d := st.Cols["loginreqs"][req.ID]
	if d == nil || d.Deleted || str(d.Data, "status") != "pending" {
		fail(w, 409, "This request has already been decided or withdrawn.")
		return
	}
	if !isAdmin(u) && !inScope(u, str(d.Data, "projectId")) {
		fail(w, 403, "This site is not among your sites.")
		return
	}
	nd := shallowCopy(d.Data)
	nd["decidedBy"], nd["decidedByName"], nd["decidedAt"], nd["decisionNote"] = u.ID, u.Name, time.Now().UnixMilli(), strings.TrimSpace(req.Note)
	if req.Approve && str(nd, "kind") == "new" {
		un := strings.ToLower(strings.TrimSpace(req.Username))
		if !usernameRe.MatchString(un) {
			fail(w, 400, "Give the new login a valid username.")
			return
		}
		for _, x := range st.Users {
			if x.Username == un {
				fail(w, 409, "The username “"+strings.ToUpper(un)+"” is already taken.")
				return
			}
		}
		if len(req.Password) < 6 {
			fail(w, 400, "The temporary password must be at least 6 characters.")
			return
		}
		sr := str(nd, "siteRole")
		t := &User{ID: "u_" + randHex(8), Created: time.Now().UnixMilli(), Active: true, Username: un, Name: str(nd, "name"), Role: "site",
			ProjectID: str(nd, "projectId"), Phone: str(nd, "phone"), Designation: str(nd, "designation"), SiteRole: sr, SiteHead: sr == "pm" || sr == "dpm", MustChange: true}
		t.Salt = randHex(16)
		t.Hash = hashPw(req.Password, t.Salt)
		st.Users[t.ID] = t
		nd["status"], nd["userId"], nd["username"] = "approved", t.ID, un
		putDocLocked("loginreqs", req.ID, nd)
		saveLocked()
		notifyLocked()
		writeJSON(w, 200, map[string]any{"ok": true, "username": un})
		return
	}
	if req.Approve {
		t := st.Users[str(nd, "userId")]
		if t == nil {
			fail(w, 404, "The login no longer exists.")
			return
		}
		t.Name, t.Designation, t.Phone = str(nd, "name"), str(nd, "designation"), str(nd, "phone")
		nd["status"] = "approved"
	} else {
		nd["status"] = "rejected"
	}
	putDocLocked("loginreqs", req.ID, nd)
	saveLocked()
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true})
}

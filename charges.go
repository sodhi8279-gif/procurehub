package main

import (
	"net/http"
	"sort"
)

// Several charges for one person (9.20.0).
// A person who looks after HQ work and also a site (or several sites) keeps one login for
// each charge, e.g. his HQ login and RGS-006-1 for the site. The administrator links them
// (Logins → Charges); the person then switches between them from the menu without signing
// out and in again. Each charge keeps its own rights, so the records show which charge did
// what. Linked logins share a charge group id (User.Charges).

// the other logins of the same person (callers hold mu or read a stable user)
func chargesOf(u *User) []map[string]any {
	out := []map[string]any{}
	if u == nil || u.Charges == "" {
		return out
	}
	for _, x := range st.Users {
		if x.ID != u.ID && x.Active && x.Charges == u.Charges {
			out = append(out, map[string]any{"id": x.ID, "username": x.Username, "role": x.Role, "projectId": x.ProjectID, "siteRole": x.SiteRole, "admin": isAdmin(x),
				"accessRole": func() string {
					if x.Access != nil {
						return x.Access.Role
					}
					return ""
				}()})
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i]["username"].(string) < out[j]["username"].(string) })
	return out
}

// POST {id, with:[ids]}: the logins "with" belong to the same person as "id" (administrator).
// Logins taken out of the list are unlinked.
func hCharges(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		ID   string
		With []string
	}
	if !readJSON(w, r, &req, 1<<16) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	me := st.Users[req.ID]
	if me == nil {
		fail(w, 404, "This login no longer exists.")
		return
	}
	g := me.Charges
	if g == "" {
		g = "c_" + randHex(8)
	}
	keep := map[string]bool{me.ID: true}
	for _, id := range req.With {
		x := st.Users[id]
		if x == nil {
			fail(w, 404, "A login in the list no longer exists. Reload the page.")
			return
		}
		if x.Charges != "" && x.Charges != g { // he was linked to someone else's group
			fail(w, 409, x.Name+" ("+x.Username+") is already linked to other logins. Unlink him there first.")
			return
		}
		keep[id] = true
	}
	for _, x := range st.Users {
		if x.Charges == g && !keep[x.ID] {
			x.Charges = ""
		}
	}
	if len(keep) == 1 {
		me.Charges = ""
	} else {
		for id := range keep {
			st.Users[id].Charges = g
		}
	}
	auditLocked(u, "update", "users", me.ID, map[string]any{"name": me.Name}, map[string]any{"charges": len(keep)})
	saveLocked()
	writeJSON(w, 200, map[string]any{"ok": true})
}

// POST {to}: continue as another login of the same person
func hSwitch(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct{ To string }
	if !readJSON(w, r, &req, 1<<12) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	t := st.Users[req.To]
	if t == nil || !t.Active || u.Charges == "" || t.Charges != u.Charges || t.ID == u.ID {
		fail(w, 403, "That login is not one of your charges.")
		return
	}
	if c, err := r.Cookie("ph_session"); err == nil {
		delete(st.Sessions, c.Value)
	}
	startSession(w, r, t)
	auditLocked(t, "update", "users", t.ID, map[string]any{"name": t.Name}, map[string]any{"switchedFrom": u.Username})
	saveLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "user": publicUser(t)})
}

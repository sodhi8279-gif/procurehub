package main

import "net/http"

// One site login for several sites (9.25.0).
// A project manager (or any site login) can be given more sites besides his own (User.Sites).
// He signs in once and picks the site he works on from "My sites"; the session remembers it
// (Session.Project) and every site rule — what he sees, what he may enter or approve — then
// applies to that site exactly as for a login of that site.

func siteAllowed(u *User, pid string) bool {
	if u == nil || u.Role != "site" {
		return false
	}
	if pid == u.ProjectID {
		return true
	}
	for _, p := range u.Sites {
		if p == pid {
			return true
		}
	}
	return false
}

// the sites he can work on (u may be the per-request copy; the stored record has the list)
func sitesOf(u *User) []map[string]any {
	out := []map[string]any{}
	if u == nil || u.Role != "site" {
		return out
	}
	real := st.Users[u.ID]
	if real == nil || len(real.Sites) == 0 {
		return out
	}
	for _, p := range append([]string{real.ProjectID}, real.Sites...) {
		if d := projectDoc(p); d != nil {
			out = append(out, map[string]any{"id": p, "code": str(d, "code"), "name": str(d, "name"), "home": p == real.ProjectID})
		}
	}
	return out
}

// POST {projectId}: work on another of his sites
func hSiteSwitch(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct{ ProjectID string }
	if !readJSON(w, r, &req, 1<<12) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	real := st.Users[u.ID]
	if real == nil || !siteAllowed(real, req.ProjectID) || projectDoc(req.ProjectID) == nil {
		fail(w, 403, "That site is not given to you.")
		return
	}
	c, err := r.Cookie("ph_session")
	if err != nil || st.Sessions[c.Value] == nil {
		fail(w, 401, "Please sign in.")
		return
	}
	st.Sessions[c.Value].Project = req.ProjectID
	saveLocked()
	writeJSON(w, 200, map[string]any{"ok": true})
}

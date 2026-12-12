package main

// "View as" (9.59.0): the administrator opens ProcureHub exactly as any HQ or site login sees it —
// that person's menu, sites, rights and data — read-only. The server refuses every change in such a
// session (authed / hWrite, like the view-only login), the person's own sign-in record and
// notifications are not touched, and "Back to my login" returns to the administrator's own session.

import (
	"net/http"
	"time"
)

// a session opened by the administrator to look through someone else's login
func readOnly(u *User) bool { return isViewer(u) || (u != nil && u.ViewBy != "") }

// what a "view as" session may still POST: building an Excel download, and going back
var viewAsMayPost = map[string]bool{"/api/xlsx": true, "/api/viewas/end": true, "/api/logout": true}

// POST {id}: the administrator opens that login read-only
func hViewAs(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct{ ID string }
	if !readJSON(w, r, &req, 1<<12) {
		return
	}
	if !isAdmin(u) || u.ViewBy != "" {
		fail(w, 403, "Only the administrator can view the software as another login.")
		return
	}
	c, err := r.Cookie("ph_session")
	if err != nil {
		fail(w, 401, "Please sign in.")
		return
	}
	mu.Lock()
	defer mu.Unlock()
	t := st.Users[req.ID]
	if t == nil || t.ID == u.ID {
		fail(w, 404, "Choose another login.")
		return
	}
	tok := randHex(32)
	st.Sessions[tok] = &Session{UserID: t.ID, Seen: time.Now().UnixMilli(), ViewAs: u.ID, Back: c.Value}
	secure := r.TLS != nil
	http.SetCookie(w, &http.Cookie{Name: "ph_session", Value: tok, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: secure, MaxAge: int(sessionTTL.Seconds())})
	auditLocked(u, "update", "users", t.ID, map[string]any{"name": t.Name}, map[string]any{"viewedAs": t.Username})
	saveLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "user": publicUser(t)})
}

// POST: leave "view as" and return to the administrator's own login
func hViewAsEnd(w http.ResponseWriter, r *http.Request, u *User) {
	c, err := r.Cookie("ph_session")
	if err != nil {
		fail(w, 401, "Please sign in.")
		return
	}
	mu.Lock()
	defer mu.Unlock()
	s := st.Sessions[c.Value]
	if s == nil || s.ViewAs == "" {
		writeJSON(w, 200, map[string]any{"ok": true})
		return
	}
	back := s.Back
	delete(st.Sessions, c.Value)
	secure := r.TLS != nil
	if b := st.Sessions[back]; b != nil && b.UserID == s.ViewAs && time.Since(time.UnixMilli(b.Seen)) < sessionTTL {
		b.Seen = time.Now().UnixMilli()
		http.SetCookie(w, &http.Cookie{Name: "ph_session", Value: back, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: secure, MaxAge: int(sessionTTL.Seconds())})
		saveLocked()
		writeJSON(w, 200, map[string]any{"ok": true})
		return
	}
	http.SetCookie(w, &http.Cookie{Name: "ph_session", Value: "", Path: "/", MaxAge: -1})
	saveLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "signin": true})
}

// the administrator's name, shown on the banner of a "view as" session
func viewByName(u *User) string {
	if u == nil || u.ViewBy == "" {
		return ""
	}
	if a := st.Users[u.ViewBy]; a != nil {
		return a.Name
	}
	return "Administrator"
}

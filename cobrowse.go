package main

// Live help (9.32.0): an administrator sees the screen of a logged-in user live — to teach the
// software — and, if the user allows, works on it: clicks, types, scrolls, points, sends notes.
// The user is always asked first (Allow / Deny), sees a red bar while shared, and can stop at any
// time. Nothing is stored: sessions and screen frames live in memory only and end when either side
// stops, or by themselves after 45 seconds of silence. Start and end are written to the server log.
//
// What is shared is the program's own page (its HTML), not the computer's screen.

import (
	"log"
	"net/http"
	"sync"
	"time"
)

type cbEvent struct {
	T     string  `json:"t"`
	Path  []int   `json:"path,omitempty"`
	Value string  `json:"value,omitempty"`
	Check *bool   `json:"check,omitempty"`
	X     float64 `json:"x,omitempty"`
	Y     float64 `json:"y,omitempty"`
	Text  string  `json:"text,omitempty"`
}

type cbSession struct {
	ID, Admin, AdminName, User, Tab string
	Mode                            string // "view" | "guide"
	State                           string // "asked" | "live" | "ended"
	Why                             string
	Frame                           map[string]any
	Seq                             int
	Events                          []cbEvent
	Started, UserSeen, AdminSeen    time.Time
}

var (
	cbMu       sync.Mutex
	cbSessions = map[string]*cbSession{}
	cbSeen     = map[string]time.Time{} // user id → last time a tab of theirs checked in
	cbWhere    = map[string]string{}    // user id → page they are on
)

func cbSweepLocked() {
	now := time.Now()
	for id, s := range cbSessions {
		if s.State == "ended" && now.Sub(s.UserSeen) > 2*time.Minute && now.Sub(s.AdminSeen) > 2*time.Minute {
			delete(cbSessions, id)
			continue
		}
		if s.State != "ended" && (now.Sub(s.UserSeen) > 45*time.Second && now.Sub(s.Started) > 60*time.Second || now.Sub(s.AdminSeen) > 45*time.Second) {
			s.State, s.Why = "ended", "connection lost"
			s.Frame, s.Events = nil, nil
			log.Printf("Live help %s ended: connection lost", s.ID)
		}
	}
}

func cbFor(id string) *cbSession {
	s := cbSessions[id]
	if s == nil {
		return nil
	}
	return s
}

// GET-ish: every tab checks in here (every few seconds; often while shared).
func hCbPoll(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Tab, Page string
	}
	if !readJSON(w, r, &req, 1<<14) {
		return
	}
	cbMu.Lock()
	defer cbMu.Unlock()
	cbSweepLocked()
	now := time.Now()
	cbSeen[u.ID] = now
	if req.Page != "" {
		cbWhere[u.ID] = clip(req.Page, 60)
	}
	out := map[string]any{"ok": true}
	for _, s := range cbSessions {
		if s.User != u.ID || s.State == "ended" && now.Sub(s.Started) > 2*time.Minute {
			continue
		}
		if s.State == "asked" && s.Tab == "" {
			out["ask"] = map[string]any{"id": s.ID, "admin": s.AdminName, "mode": s.Mode}
		}
		if s.Tab == req.Tab && req.Tab != "" {
			s.UserSeen = now
			out["live"] = map[string]any{"id": s.ID, "admin": s.AdminName, "mode": s.Mode, "state": s.State, "events": s.Events}
			s.Events = nil
		}
	}
	writeJSON(w, 200, out)
}

// the user answers the request (from one tab)
func hCbAnswer(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		ID, Tab string
		Allow   bool
	}
	if !readJSON(w, r, &req, 1<<12) {
		return
	}
	cbMu.Lock()
	defer cbMu.Unlock()
	s := cbFor(req.ID)
	if s == nil || s.User != u.ID || s.State != "asked" || s.Tab != "" {
		fail(w, 404, "This request has already ended.")
		return
	}
	if !req.Allow {
		s.State, s.Why = "ended", "the user said no"
		log.Printf("Live help %s: %s declined", s.ID, u.Username)
	} else {
		s.State, s.Tab, s.UserSeen = "live", clip(req.Tab, 40), time.Now()
		log.Printf("Live help %s: %s allowed %s (%s)", s.ID, u.Username, s.AdminName, s.Mode)
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

// the user's tab sends its screen
func hCbFrame(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		ID, Tab string
		Frame   map[string]any
	}
	if !readJSON(w, r, &req, 6<<20) {
		return
	}
	cbMu.Lock()
	defer cbMu.Unlock()
	s := cbFor(req.ID)
	if s == nil || s.User != u.ID || s.Tab != req.Tab || s.State != "live" {
		fail(w, 409, "Screen sharing has stopped.")
		return
	}
	s.Seq++
	req.Frame["seq"] = s.Seq
	s.Frame, s.UserSeen = req.Frame, time.Now()
	writeJSON(w, 200, map[string]any{"ok": true})
}

// either side stops
func hCbEnd(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct{ ID string }
	if !readJSON(w, r, &req, 1<<12) {
		return
	}
	cbMu.Lock()
	defer cbMu.Unlock()
	s := cbFor(req.ID)
	if s == nil || (s.User != u.ID && s.Admin != u.ID) {
		fail(w, 404, "Not found.")
		return
	}
	if s.State != "ended" {
		who := "the user"
		if u.ID == s.Admin {
			who = "the administrator"
		}
		s.State, s.Why, s.Frame, s.Events = "ended", "stopped by "+who, nil, nil
		log.Printf("Live help %s ended by %s", s.ID, u.Username)
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

// administrator: who is online, start, watch, act
func hCbAdmin(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Op, ID, User, Mode string
		Since              int
		Ev                 *cbEvent
	}
	if !readJSON(w, r, &req, 1<<16) {
		return
	}
	cbMu.Lock()
	defer cbMu.Unlock()
	cbSweepLocked()
	now := time.Now()
	switch req.Op {
	case "online":
		mu.Lock()
		var list []map[string]any
		for id, t := range cbSeen {
			if now.Sub(t) > 40*time.Second || id == u.ID {
				continue
			}
			x := st.Users[id]
			if x == nil || !x.Active {
				continue
			}
			list = append(list, map[string]any{"id": id, "username": x.Username, "name": x.Name, "role": x.Role, "projectId": x.ProjectID, "siteRole": x.SiteRole, "ago": int(now.Sub(t).Seconds()), "page": cbWhere[id]})
		}
		mu.Unlock()
		writeJSON(w, 200, map[string]any{"ok": true, "users": list})
	case "start":
		mu.Lock()
		x := st.Users[req.User]
		mu.Unlock()
		if x == nil || !x.Active {
			fail(w, 404, "User not found.")
			return
		}
		if now.Sub(cbSeen[req.User]) > 40*time.Second {
			fail(w, 409, x.Name+" is not using the software right now.")
			return
		}
		for _, s := range cbSessions {
			if s.User == req.User && s.State != "ended" {
				s.State, s.Why = "ended", "replaced by a new request"
			}
		}
		mode := "view"
		if req.Mode == "guide" {
			mode = "guide"
		}
		s := &cbSession{ID: randHex(12), Admin: u.ID, AdminName: u.Name, User: req.User, Mode: mode, State: "asked", Started: now, AdminSeen: now, UserSeen: now}
		cbSessions[s.ID] = s
		log.Printf("Live help %s: %s asked to %s the screen of %s", s.ID, u.Username, map[string]string{"view": "view", "guide": "view and guide"}[mode], x.Username)
		writeJSON(w, 200, map[string]any{"ok": true, "id": s.ID})
	case "watch":
		s := cbFor(req.ID)
		if s == nil || s.Admin != u.ID {
			fail(w, 404, "This session has ended.")
			return
		}
		s.AdminSeen = now
		out := map[string]any{"ok": true, "state": s.State, "why": s.Why, "mode": s.Mode, "seq": s.Seq}
		if s.Frame != nil && s.Seq > req.Since {
			out["frame"] = s.Frame
		}
		writeJSON(w, 200, out)
	case "event":
		s := cbFor(req.ID)
		if s == nil || s.Admin != u.ID || s.State != "live" || req.Ev == nil {
			fail(w, 409, "This session has ended.")
			return
		}
		e := *req.Ev
		switch e.T {
		case "pointer", "note":
		case "click", "input", "scroll", "key":
			if s.Mode != "guide" {
				fail(w, 403, "The user allowed viewing only.")
				return
			}
		default:
			fail(w, 400, "Unknown action.")
			return
		}
		e.Text, e.Value = clip(e.Text, 500), clip(e.Value, 5000)
		if len(e.Path) > 80 {
			fail(w, 400, "Bad target.")
			return
		}
		if e.T == "pointer" && len(s.Events) > 0 && s.Events[len(s.Events)-1].T == "pointer" {
			s.Events[len(s.Events)-1] = e
		} else if len(s.Events) < 200 {
			s.Events = append(s.Events, e)
		}
		s.AdminSeen = now
		writeJSON(w, 200, map[string]any{"ok": true})
	default:
		fail(w, 400, "Unknown request.")
	}
}

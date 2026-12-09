package main

import (
	"net/http"
	"sort"
	"time"
)

// hMySeen marks notifications (bell messages) as seen for the signed-in login, or shows them again (9.48.2).
// Keys are the message texts; a message whose text changes (e.g. a new count) shows again.
func hMySeen(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Keys  []string `json:"keys"`
		Reset bool     `json:"reset"`
	}
	if !readJSON(w, r, &req, 1<<16) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	x := st.Users[u.ID]
	if x == nil {
		fail(w, 404, "User not found.")
		return
	}
	if req.Reset {
		x.AlertSeen = nil
	} else {
		if x.AlertSeen == nil {
			x.AlertSeen = map[string]int64{}
		}
		now := time.Now().UnixMilli()
		for i, k := range req.Keys {
			if i >= 100 {
				break
			}
			if k = clip(k, 300); k != "" {
				x.AlertSeen[k] = now
			}
		}
		// keep the latest 400 and nothing older than 60 days
		type kv struct {
			k  string
			at int64
		}
		var all []kv
		for k, at := range x.AlertSeen {
			if now-at < 60*86400000 {
				all = append(all, kv{k, at})
			}
		}
		sort.Slice(all, func(i, j int) bool { return all[i].at > all[j].at })
		if len(all) > 400 {
			all = all[:400]
		}
		x.AlertSeen = make(map[string]int64, len(all))
		for _, e := range all {
			x.AlertSeen[e.k] = e.at
		}
	}
	saveLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "alertSeen": x.AlertSeen})
}

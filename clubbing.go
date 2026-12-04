package main

// Club demands (9.38.0).
// A demand can be made the RUNNING DEMAND of its site ("clubOpen"). Every demand the
// site raises after that is added into it by itself — once it has passed pre-check
// (when pre-check is on) and is not sent back to site. Older demands of the site can
// be merged into it by hand. Only items still free move across: not yet on an RFQ,
// PO, transfer, store issue, cart or cash purchase, and not rejected / delivered.
// Items already being bought stay on their own demand with their history. A demand
// left with nothing is closed as "Merged into MR/…".

import (
	"errors"
	"net/http"
	"time"
)

var clubBusyKeys = []string{"poId", "poNo", "rfqId", "rfqNo", "transferId", "fromStock", "buyVia", "boughtCash", "cashId", "cashNo", "emgPo", "jwVendor"}

// refersTo: does any value inside v point at this demand line?
func refersTo(v any, ind, line string) bool {
	switch x := v.(type) {
	case map[string]any:
		if s, _ := x["indentId"].(string); s == ind {
			if l, _ := x["lineId"].(string); l == line {
				return true
			}
		}
		for _, y := range x {
			if refersTo(y, ind, line) {
				return true
			}
		}
	case []any:
		for _, y := range x {
			if refersTo(y, ind, line) {
				return true
			}
		}
	case string:
		return x == ind+"|"+line
	}
	return false
}

func clubLineFreeLocked(indID string, l map[string]any) bool {
	switch str(l, "status") {
	case "", "pending", "hold", "approved":
	default:
		return false
	}
	for _, k := range clubBusyKeys {
		if v, ok := l[k]; ok && v != nil && v != "" && v != false {
			return false
		}
	}
	lid := str(l, "id")
	for _, col := range []string{"rfqs", "pos", "dispatches", "carts", "cashbuys", "grns", "mailquotes", "siteissues", "consumption", "jobwork"} {
		for _, d := range st.Cols[col] {
			if d != nil && !d.Deleted && d.Data != nil && !(col == "carts" && d.Data["auto"] == true) && refersTo(d.Data, indID, lid) { // a site cart only gathers; it does not hold an item
				return false
			}
		}
	}
	return true
}

// clubWhyNot: why demand b cannot be merged (empty = it can)
func clubWhyNot(a, b map[string]any, aid, bid string) string {
	switch {
	case a == nil || b == nil:
		return "The demand was not found."
	case aid == bid:
		return "A demand cannot be merged into itself."
	case str(a, "projectId") != str(b, "projectId"):
		return "Only demands of the same site can be merged."
	case a["cancelled"] == true:
		return str(a, "no") + " is cancelled."
	case b["cancelled"] == true:
		return str(b, "no") + " is cancelled or already merged."
	case b["emergency"] != nil:
		return str(b, "no") + " is an emergency purchase; it is not merged."
	case b["clubOpen"] == true:
		return str(b, "no") + " is itself a running demand."
	}
	if pc, _ := b["precheck"].(map[string]any); pc != nil && str(pc, "status") == "pending" {
		return str(b, "no") + " is waiting for pre-check."
	}
	if am, _ := b["amend"].(map[string]any); am != nil && str(am, "status") == "open" {
		return str(b, "no") + " is sent back to site for correction."
	}
	return ""
}

// clubMergeLocked moves the free items of demand bid into demand aid.
func clubMergeLocked(u *User, aid, bid string, auto bool) (int, error) {
	ad, bd := st.Cols["indents"][aid], st.Cols["indents"][bid]
	if ad == nil || ad.Deleted || bd == nil || bd.Deleted {
		return 0, errors.New("The demand was not found.")
	}
	a, b := shallowCopy(ad.Data), shallowCopy(bd.Data)
	if why := clubWhyNot(a, b, aid, bid); why != "" {
		return 0, errors.New(why)
	}
	now := time.Now().UnixMilli()
	have := map[string]bool{}
	for _, l := range subList(a, "lines") {
		have[str(l, "id")] = true
	}
	alines, _ := a["lines"].([]any)
	var stay []any
	n := 0
	for _, l := range subList(b, "lines") {
		if !clubLineFreeLocked(bid, l) {
			stay = append(stay, l)
			continue
		}
		m := shallowCopy(l)
		id := str(m, "id")
		for id == "" || have[id] {
			id = "m" + randHex(5)
		}
		have[id] = true
		m["id"] = id
		m["fromMr"], m["fromIndentId"], m["fromLineId"], m["mergedAt"] = str(b, "no"), bid, str(l, "id"), now
		if str(m, "requiredBy") == "" {
			m["requiredBy"] = str(b, "requiredBy")
		}
		if str(m, "requestedBy") == "" {
			m["requestedBy"] = firstNonEmpty(str(b, "requestedBy"), str(b, "createdByName"))
		}
		alines = append(alines, m)
		n++
	}
	if n == 0 {
		return 0, errors.New("Nothing on " + str(b, "no") + " can be moved — its items are already being bought, delivered or rejected.")
	}
	a["lines"] = alines
	mf, _ := a["mergedFrom"].([]any)
	a["mergedFrom"] = append(mf, map[string]any{"id": bid, "no": str(b, "no"), "date": str(b, "date"), "lines": n, "at": now, "byName": u.Name, "auto": auto})
	if len(stay) == 0 {
		b["lines"] = []any{}
		b["cancelled"], b["mergedInto"], b["mergedIntoNo"] = true, aid, str(a, "no")
		b["cancelledAt"], b["cancelledByName"], b["cancelReason"] = now, u.Name, "Merged into "+str(a, "no")
	} else {
		b["lines"] = stay
		mp, _ := b["mergedPart"].([]any)
		b["mergedPart"] = append(mp, map[string]any{"into": aid, "no": str(a, "no"), "lines": n, "at": now, "byName": u.Name})
	}
	putDocLocked("indents", aid, a)
	putDocLocked("indents", bid, b)
	auditLocked(u, "update", "indents", aid, nil, map[string]any{"mergedFrom": str(b, "no"), "lines": n, "auto": auto})
	auditLocked(u, "update", "indents", bid, nil, map[string]any{"mergedInto": str(a, "no"), "lines": n})
	return n, nil
}

// after any write to a demand: add it to its site's running demand, if there is one
func clubAutoLocked(u *User, bid string) {
	bd := st.Cols["indents"][bid]
	if bd == nil || bd.Deleted || bd.Data == nil {
		return
	}
	b := bd.Data
	if b["cancelled"] == true || b["clubOpen"] == true || b["emergency"] != nil {
		return
	}
	pid := str(b, "projectId")
	for aid, ad := range st.Cols["indents"] {
		if ad == nil || ad.Deleted || ad.Data == nil || aid == bid || ad.Data["clubOpen"] != true || ad.Data["cancelled"] == true || str(ad.Data, "projectId") != pid {
			continue
		}
		for _, x := range anyList(ad.Data["clubOld"]) { // demands that existed when it was made running: merged by hand only
			if x == bid {
				return
			}
		}
		if clubWhyNot(ad.Data, b, aid, bid) != "" {
			return
		}
		clubMergeLocked(u, aid, bid, true)
		return
	}
}

func clubAllowed(u *User, pid string) bool {
	if u.Role == "hq" {
		return (isAdmin(u) || canAny(u, "demands_approve", "demands_precheck")) && inScope(u, pid)
	}
	return sitePM(u) && u.ProjectID == pid
}

// POST /api/indents/club {id, on}: make (or stop) the running demand of its site
func hIndentClub(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		ID string
		On bool
	}
	if !readJSON(w, r, &req, 4096) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	d := st.Cols["indents"][req.ID]
	if d == nil || d.Deleted || d.Data == nil {
		fail(w, 404, "The demand was not found.")
		return
	}
	a := shallowCopy(d.Data)
	pid := str(a, "projectId")
	if !clubAllowed(u, pid) {
		fail(w, 403, "You may not club the demands of this site.")
		return
	}
	if req.On && (a["cancelled"] == true || a["emergency"] != nil) {
		fail(w, 400, "A cancelled or emergency demand cannot be the running demand.")
		return
	}
	now := time.Now().UnixMilli()
	if req.On {
		for id, x := range st.Cols["indents"] {
			if id != req.ID && x != nil && !x.Deleted && x.Data != nil && x.Data["clubOpen"] == true && str(x.Data, "projectId") == pid {
				o := shallowCopy(x.Data)
				delete(o, "clubOpen")
				putDocLocked("indents", id, o)
			}
		}
		old := []any{}
		for id, x := range st.Cols["indents"] {
			if id != req.ID && x != nil && !x.Deleted && x.Data != nil && str(x.Data, "projectId") == pid && x.Data["cancelled"] != true {
				old = append(old, id)
			}
		}
		a["clubOpen"], a["clubSince"], a["clubByName"], a["clubOld"] = true, now, u.Name, old
	} else {
		delete(a, "clubOpen")
		a["clubStoppedAt"] = now
	}
	putDocLocked("indents", req.ID, a)
	auditLocked(u, "update", "indents", req.ID, nil, map[string]any{"clubOpen": req.On})
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true})
}

// POST /api/indents/merge {into, from:[ids]}: merge demands of the site into one
func hIndentMerge(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Into string
		From []string
	}
	if !readJSON(w, r, &req, 1<<15) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	a := docData("indents", req.Into)
	if a == nil {
		fail(w, 404, "The demand was not found.")
		return
	}
	if !clubAllowed(u, str(a, "projectId")) {
		fail(w, 403, "You may not merge the demands of this site.")
		return
	}
	moved, done := 0, []string{}
	var errs []string
	for _, f := range req.From {
		n, err := clubMergeLocked(u, req.Into, f, false)
		if err != nil {
			errs = append(errs, err.Error())
			continue
		}
		moved += n
		done = append(done, f)
	}
	if moved == 0 {
		msg := "Nothing was merged."
		if len(errs) > 0 {
			msg = errs[0]
		}
		fail(w, 400, msg)
		return
	}
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "moved": moved, "merged": done, "skipped": errs})
}

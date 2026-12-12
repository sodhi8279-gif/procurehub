package main

import (
	"net/http"
	"strings"
	"time"
)

// Delete a demand completely (9.26.0).
// Only people given the right "demand_purge" can do it, with a reason, at any stage before
// material for it has been dispatched (on the road or received at site) — even after an RFQ,
// a purchase order or a cash purchase draft. The demand is removed, and its lines are taken
// out of RFQs, purchase orders, carts and dispatches not yet sent; an RFQ, PO or dispatch left
// with nothing is removed too. Material already received in the HQ store stays there as free
// stock. Only the audit log keeps a note of the deletion, with the reason.

func delDocLocked(col, id string) {
	if c := st.Cols[col]; c != nil && c[id] != nil {
		st.Rev++
		c[id] = &Doc{Rev: st.Rev, Deleted: true}
	}
}

// what blocks deleting the demand: material for it already sent to or received at site
func purgeBlockers(iid string) []string {
	out := []string{}
	for _, d := range st.Cols["dispatches"] {
		if d.Deleted || d.Data == nil {
			continue
		}
		s := str(d.Data, "status")
		if s != "in_transit" && s != "delivered" && s != "short" {
			continue
		}
		for _, l := range anyList(d.Data["lines"]) {
			if m, ok := l.(map[string]any); ok && str(m, "indentId") == iid {
				out = append(out, str(d.Data, "no")+" ("+map[string]string{"in_transit": "on the road", "delivered": "received at site", "short": "received at site"}[s]+")")
				break
			}
		}
	}
	for _, d := range st.Cols["cashbuys"] {
		if d.Deleted || d.Data == nil {
			continue
		}
		s := str(d.Data, "status")
		if s == "draft" || s == "rejected" {
			continue
		}
		for _, x := range anyList(d.Data["srcs"]) {
			if m, ok := x.(map[string]any); ok && str(m, "indentId") == iid {
				out = append(out, str(d.Data, "no")+" (cash purchase)")
				break
			}
		}
	}
	return out
}

// take the demand's share out of lines carrying srcs (RFQ and PO lines); returns the lines left
func dropSrcs(lines []any, iid string, received map[string]float64) ([]any, bool) {
	var keep []any
	changed := false
	for _, l := range lines {
		m, ok := l.(map[string]any)
		if !ok {
			keep = append(keep, l)
			continue
		}
		var srcs []any
		cut := 0.0
		for _, s := range anyList(m["srcs"]) {
			if sm, ok := s.(map[string]any); ok && str(sm, "indentId") == iid {
				cut += fnum(sm["qty"])
				continue
			}
			srcs = append(srcs, s)
		}
		if cut == 0 && len(srcs) == len(anyList(m["srcs"])) {
			keep = append(keep, m)
			continue
		}
		changed = true
		nl := shallowCopy(m)
		q := fnum(m["qty"]) - cut
		if r := received[str(m, "key")]; q < r { // what already came into the HQ store stays on the order
			q = r
		}
		if len(srcs) == 0 && q <= 0.0001 {
			continue
		}
		if q < 0 {
			q = 0
		}
		nl["qty"], nl["srcs"] = q, srcs
		keep = append(keep, nl)
	}
	return keep, changed
}

// POST {id, reason}
func hPurgeDemand(w http.ResponseWriter, r *http.Request, u *User) {
	if u.Role != "hq" || !can(u, "demand_purge") {
		fail(w, 403, "Only people given the right to delete demands can do this.")
		return
	}
	var req struct{ ID, Reason string }
	if !readJSON(w, r, &req, 1<<14) {
		return
	}
	reason := strings.TrimSpace(req.Reason)
	if len([]rune(reason)) < 5 {
		fail(w, 400, "Write the reason for deleting this demand.")
		return
	}
	mu.Lock()
	defer mu.Unlock()
	ind := st.Cols["indents"][req.ID]
	if ind == nil || ind.Deleted || ind.Data == nil {
		fail(w, 404, "This demand no longer exists.")
		return
	}
	if !inScope(u, str(ind.Data, "projectId")) {
		fail(w, 403, "This site is not among your sites.")
		return
	}
	if b := purgeBlockers(req.ID); len(b) > 0 {
		fail(w, 409, "Material for this demand has already gone out: "+strings.Join(b, ", ")+". It can no longer be deleted; use a return or a correction instead.")
		return
	}
	done := map[string]int{}
	// dispatches not yet sent (ordered with the vendor, or waiting to be sent)
	for id, d := range st.Cols["dispatches"] {
		if d.Deleted || d.Data == nil {
			continue
		}
		var keep []any
		hit := false
		for _, l := range anyList(d.Data["lines"]) {
			if m, ok := l.(map[string]any); ok && str(m, "indentId") == req.ID {
				hit = true
				continue
			}
			keep = append(keep, l)
		}
		if !hit {
			continue
		}
		if len(keep) == 0 {
			delDocLocked("dispatches", id)
		} else {
			nd := shallowCopy(d.Data)
			nd["lines"] = keep
			putDocLocked("dispatches", id, nd)
		}
		done["dispatches"]++
	}
	// what has come into the HQ store against each PO line
	recv := map[string]map[string]float64{}
	for _, g := range st.Cols["grns"] {
		if g.Deleted || g.Data == nil || str(g.Data, "poId") == "" {
			continue
		}
		m := recv[str(g.Data, "poId")]
		if m == nil {
			m = map[string]float64{}
			recv[str(g.Data, "poId")] = m
		}
		for _, l := range anyList(g.Data["lines"]) {
			if lm, ok := l.(map[string]any); ok {
				m[str(lm, "key")] += fnum(lm["acc"])
			}
		}
	}
	for _, col := range []string{"rfqs", "pos"} {
		for id, d := range st.Cols[col] {
			if d.Deleted || d.Data == nil {
				continue
			}
			keep, changed := dropSrcs(anyList(d.Data["lines"]), req.ID, recv[id])
			if !changed {
				continue
			}
			if len(keep) == 0 {
				delDocLocked(col, id)
			} else {
				nd := shallowCopy(d.Data)
				nd["lines"] = keep
				putDocLocked(col, id, nd)
			}
			done[col]++
		}
	}
	// carts and cash purchase drafts
	for id, d := range st.Cols["carts"] {
		if d.Deleted || d.Data == nil {
			continue
		}
		var keep []any
		for _, it := range anyList(d.Data["items"]) {
			if m, ok := it.(map[string]any); ok && str(m, "indentId") == req.ID {
				continue
			}
			keep = append(keep, it)
		}
		if len(keep) != len(anyList(d.Data["items"])) {
			nd := shallowCopy(d.Data)
			nd["items"] = keep
			putDocLocked("carts", id, nd)
			done["carts"]++
		}
	}
	for id, d := range st.Cols["cashbuys"] {
		if d.Deleted || d.Data == nil {
			continue
		}
		var keep []any
		for _, x := range anyList(d.Data["srcs"]) {
			if m, ok := x.(map[string]any); ok && str(m, "indentId") == req.ID {
				continue
			}
			keep = append(keep, x)
		}
		if len(keep) != len(anyList(d.Data["srcs"])) {
			nd := shallowCopy(d.Data)
			nd["srcs"] = keep
			if str(nd, "indentId") == req.ID {
				delete(nd, "indentId")
			}
			putDocLocked("cashbuys", id, nd)
			done["cashbuys"]++
		}
	}
	no, pid := str(ind.Data, "no"), str(ind.Data, "projectId")
	delDocLocked("indents", req.ID)
	auditLocked(u, "delete", "indents", req.ID, map[string]any{"no": no, "projectId": pid},
		map[string]any{"purged": true, "reason": reason, "mrNo": no, "rfqs": done["rfqs"], "pos": done["pos"], "dispatches": done["dispatches"], "carts": done["carts"], "at": time.Now().UnixMilli()})
	saveLocked()
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "no": no, "changed": done})
}

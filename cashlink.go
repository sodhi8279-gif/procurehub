package main

// Linking a cash purchase already made to the demand item it covered (9.34.0).
// An item asked for in a demand is sometimes bought urgently in cash before the demand is
// processed. HQ (demand approver / purchase manager / cash approver) or the site's project manager
// says which cash purchase bought it: the demand item leaves the procurement queue and shows
// "Bought in cash · CP/…" (delivered once the cash purchase is finally approved). If less was
// bought than asked, the item is split and the rest stays on the demand.

import (
	"errors"
	"net/http"
	"strings"
	"time"
)

func cashLinkAllowed(u *User, pid string) bool {
	if u.Role == "hq" {
		return isAdmin(u) || (canAny(u, "demands_approve", "po_approve", "cash_approve", "cash_final") && inScope(u, pid))
	}
	return u.ProjectID == pid && sitePM(u)
}

func hCashLink(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Cash, Indent, Line, Note string
		Qty                      float64
	}
	if !readJSON(w, r, &req, 1<<14) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	err := func() error {
		cd := st.Cols["cashbuys"][req.Cash]
		id := st.Cols["indents"][req.Indent]
		if cd == nil || cd.Deleted || id == nil || id.Deleted {
			return errors.New("The cash purchase or the demand was not found.")
		}
		c, ind := shallowCopy(cd.Data), shallowCopy(id.Data)
		pid := str(ind, "projectId")
		if !cashLinkAllowed(u, pid) {
			return errors.New("You do not have the right to link cash purchases to this site's demands.")
		}
		if st := str(c, "status"); st == "rejected" || st == "draft" {
			return errors.New("This cash purchase is a draft or was rejected.")
		}
		if ind["cancelled"] == true {
			return errors.New("The demand is cancelled.")
		}
		if str(c, "location") == "site" && str(c, "projectId") != pid {
			return errors.New("This cash purchase was made for another site.")
		}
		for _, d := range st.Cols["cashbuys"] {
			if d == nil || d.Deleted || str(d.Data, "status") == "rejected" {
				continue
			}
			for _, s := range subList(d.Data, "srcs") {
				if str(s, "indentId") == req.Indent && str(s, "lineId") == req.Line {
					return errors.New("This demand item is already linked to cash purchase " + str(d.Data, "no") + ".")
				}
			}
		}
		lines := subList(ind, "lines")
		var out []any
		var hit map[string]any
		for _, l := range lines {
			l = shallowCopy(l)
			if str(l, "id") == req.Line {
				hit = l
			}
			out = append(out, l)
		}
		if hit == nil {
			return errors.New("The demand item was not found.")
		}
		if s := str(hit, "status"); s == "rejected" || hit["pcRemoved"] == true {
			return errors.New("This demand item was rejected or removed.")
		}
		for _, k := range []string{"poId", "rfqId", "transferId"} {
			if str(hit, k) != "" {
				return errors.New("This demand item is already in a quotation, PO or transfer.")
			}
		}
		if hit["fromStock"] == true {
			return errors.New("This demand item is already being issued from the store.")
		}
		need := fnum(hit["approvedQty"])
		if need <= 0 {
			need = fnum(hit["qty"])
		}
		q := req.Qty
		if q <= 0 || q > need+1e-9 {
			q = need
		}
		now := time.Now().UnixMilli()
		if q < need-1e-9 { // part bought in cash: the rest stays on the demand
			rest := shallowCopy(hit)
			rest["id"] = randHex(6)
			rest["qty"], rest["approvedQty"], rest["splitFrom"] = need-q, need-q, req.Line
			delete(rest, "buyVia")
			delete(rest, "boughtCash")
			out = append(out, rest)
			hit["qty"] = q
		}
		hit["approvedQty"] = q
		if s := str(hit, "status"); s == "" || s == "pending" || s == "hold" {
			hit["status"], hit["approvedAt"] = "approved", now
		}
		hit["buyVia"] = "cash"
		hit["boughtCash"] = map[string]any{"cashId": req.Cash, "no": str(c, "no"), "by": u.ID, "byName": u.Name, "at": now, "note": clip(strings.TrimSpace(req.Note), 300)}
		ind["lines"] = out
		srcs := anyList(c["srcs"])
		srcs = append(srcs, map[string]any{"indentId": req.Indent, "lineId": req.Line, "qty": q, "desc": str(hit, "desc"), "linked": true, "byName": u.Name, "at": now})
		c["srcs"] = srcs
		if str(c, "indentId") == "" {
			c["indentId"], c["indentNo"] = req.Indent, str(ind, "no")
		}
		putDocLocked("indents", req.Indent, ind)
		putDocLocked("cashbuys", req.Cash, c)
		auditLocked(u, "update", "indents", req.Indent, nil, map[string]any{"cashLink": str(c, "no"), "line": str(hit, "desc")})
		return nil
	}()
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true})
}

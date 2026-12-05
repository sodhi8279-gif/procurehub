package main

// Rate as per bill (9.37.0). A direct order can be given to a dealer without rates
// ("rate as per bill"): its PO lines carry rateOpen. When the material is received
// (HQ store inward or direct receipt at site), the rate and GST from the vendor's bill
// are entered and set on the PO line. Everything valued from PO rates — the PO total,
// the vendor ledger / purchase statement, the store and site stock values — then
// follows by itself. Only lines whose rate is still open can be set here; a rate
// already fixed is changed only by editing the PO (purchase order rights).

import (
	"errors"
	"net/http"
	"strings"
	"time"
)

func hPoRates(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Po    string
		From  string
		Rates map[string]struct {
			Rate, Gst                     float64
			BillUnit                      string
			BillRate, BillQty, BillFactor float64
		}
	}
	if !readJSON(w, r, &req, 1<<16) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	n := 0
	err := func() error {
		d := st.Cols["pos"][req.Po]
		if d == nil || d.Deleted || d.Data == nil {
			return errors.New("The purchase order was not found.")
		}
		po := shallowCopy(d.Data)
		if str(po, "status") == "cancelled" {
			return errors.New("This purchase order is cancelled.")
		}
		hq := u.Role == "hq" && (isAdmin(u) || canAny(u, "po_issue", "compare_approve", "store"))
		site := false
		if u.Role != "hq" && u.ProjectID != "" {
			for _, x := range st.Cols["dispatches"] {
				if x != nil && !x.Deleted && x.Data != nil && str(x.Data, "poId") == req.Po && str(x.Data, "type") == "direct" && str(x.Data, "projectId") == u.ProjectID {
					site = true
					break
				}
			}
		}
		if !hq && !site {
			return errors.New("You may not enter the rates of this purchase order.")
		}
		now := time.Now().UnixMilli()
		from := clip(strings.TrimSpace(req.From), 80)
		var out []any
		open := 0
		for _, l := range subList(po, "lines") {
			l = shallowCopy(l)
			x, ok := req.Rates[str(l, "key")]
			if ok && l["rateOpen"] == true {
				if !hq { // a site enters rates only for the items coming to it
					mine := false
					for _, s := range subList(l, "srcs") {
						if str(s, "projectId") == u.ProjectID {
							mine = true
						}
					}
					if !mine {
						ok = false
					}
				}
			} else {
				ok = false
			}
			if ok {
				if x.Rate <= 0 {
					return errors.New("Enter the rate of " + str(l, "desc") + ".")
				}
				if x.Gst < 0 || x.Gst > 100 {
					return errors.New("GST % of " + str(l, "desc") + " must be 0 to 100.")
				}
				l["rate"], l["gst"] = x.Rate, x.Gst
				if bu := clip(strings.TrimSpace(x.BillUnit), 20); bu != "" && x.BillFactor > 0 && x.BillRate > 0 { // 9.46.1: billed in another unit
					l["bill"] = map[string]any{"unit": bu, "rate": x.BillRate, "qty": x.BillQty, "factor": x.BillFactor}
				} else {
					delete(l, "bill")
				}
				delete(l, "rateOpen")
				l["rateSet"] = map[string]any{"at": now, "by": u.ID, "byName": u.Name, "from": from}
				n++
			}
			if l["rateOpen"] == true {
				open++
			}
			out = append(out, l)
		}
		if n == 0 {
			return errors.New("No item of this purchase order is waiting for its rate.")
		}
		po["lines"] = out
		if open == 0 {
			delete(po, "rateOpen")
			po["ratesSetAt"] = now
		}
		putDocLocked("pos", req.Po, po)
		// the deliveries of this PO no longer show these items as waiting for a rate
		for id, x := range st.Cols["dispatches"] {
			if x == nil || x.Deleted || x.Data == nil || str(x.Data, "poId") != req.Po {
				continue
			}
			dd := shallowCopy(x.Data)
			ch := false
			var dl []any
			for _, l := range subList(dd, "lines") {
				l = shallowCopy(l)
				if l["rateOpen"] == true {
					for _, pl := range out {
						if str(pl.(map[string]any), "key") == str(l, "poKey") && pl.(map[string]any)["rateOpen"] != true {
							delete(l, "rateOpen")
							ch = true
						}
					}
				}
				dl = append(dl, l)
			}
			if ch {
				dd["lines"] = dl
				putDocLocked("dispatches", id, dd)
			}
		}
		auditLocked(u, "update", "pos", req.Po, nil, map[string]any{"billRates": n, "from": from})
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
	writeJSON(w, 200, map[string]any{"ok": true, "set": n})
}

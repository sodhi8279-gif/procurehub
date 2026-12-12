package main

// Emergency purchase (7.0).
//
// When a site needs material at once, HQ settles the rate with a registered
// vendor offline (phone or a quotation in hand), buys the material and enters
// it here. One entry creates, together:
//   - a demand (MR) for the site, marked Emergency and already approved,
//   - a purchase order to the vendor, delivered direct to the site,
//   - the consignment the site receives under "Receive material".
// From the PO onwards everything works as for any other purchase: approval by
// the Director (Procurement), emailing the PO, receipt at site with the bill
// and signed challan, returns and reports.
//
// Only the administrator, the Purchase manager, the Director (Procurement) or
// an HQ user given the right "emergency_purchase" may enter one.

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"regexp"
	"strings"
	"time"
)

func canEmergency(u *User) bool {
	if u == nil || u.Role != "hq" {
		return false
	}
	if isAdmin(u) || can(u, "emergency_purchase") || can(u, "po_approve") {
		return true
	}
	return u.Access != nil && strings.EqualFold(strings.TrimSpace(u.Access.Role), "Purchase manager")
}

type emgLine struct {
	Desc      string  `json:"desc"`
	Spec      string  `json:"spec"`
	Unit      string  `json:"unit"`
	Category  string  `json:"category"`
	ItemKey   string  `json:"itemKey"`
	Qty       float64 `json:"qty"`
	Rate      float64 `json:"rate"`     // net rate, after any discount
	ListRate  float64 `json:"listRate"` // the rate before discount (9.27.0)
	Disc      float64 `json:"disc"`     // discount %
	GST       float64 `json:"gst"`
	HSN       string  `json:"hsn"`
	Note      string  `json:"note"`
	LineID    string  `json:"lineId"`
	CloseRest bool    `json:"closeRest"` // less than the demand, and the rest is not wanted any more
	IndentID  string  `json:"indentId"`  // the demand of this line, when one purchase covers several demands of the site (a cart)
}

type emgReq struct {
	ProjectID    string           `json:"projectId"`
	VendorID     string           `json:"vendorId"`
	Date         string           `json:"date"`
	RequestedBy  string           `json:"requestedBy"`
	Reason       string           `json:"reason"`
	QuoteRef     string           `json:"quoteRef"`
	QuoteDate    string           `json:"quoteDate"`
	Files        []string         `json:"files"`
	DeliveryDays float64          `json:"deliveryDays"`
	ExpectedDate string           `json:"expectedDate"`
	Payment      string           `json:"payment"`
	Freight      float64          `json:"freight"`
	Charges      []map[string]any `json:"charges"`
	RoundOff     float64          `json:"roundOff"`
	RoundAuto    bool             `json:"roundAuto"`
	Terms        string           `json:"terms"`
	Lines        []emgLine        `json:"lines"`
	Shipped      bool             `json:"shipped"`
	Vehicle      string           `json:"vehicle"`
	Driver       string           `json:"driver"`
	LrNo         string           `json:"lrNo"`
	IndentID     string           `json:"indentId"`  // bought against an existing demand
	PayMode      string           `json:"payMode"`   // NEFT, RTGS, UPI, cheque, cash or credit (9.27.0)
	PayRef       string           `json:"payRef"`    // UTR / cheque / transaction no.
	CompanyID    string           `json:"companyId"` // the company the PO is issued from (9.48.0)
}

var emgDateRe = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

func r2(x float64) float64 { return math.Round(x*100) / 100 }

// cleanCharges keeps valid "other charges" (loading, unloading, packing…) of a quotation or PO.
func cleanCharges(in []map[string]any) ([]any, error) {
	out := []any{}
	for _, c := range in {
		amt := fnum(c["amt"])
		label := clip(strings.TrimSpace(str(c, "label")), 80)
		if amt == 0 {
			continue
		}
		if label == "" {
			return nil, errors.New("Write what each extra charge is for (e.g. Loading & unloading).")
		}
		when := "before"
		if str(c, "when") == "after" {
			when = "after"
		}
		g := fnum(c["gst"])
		if when == "after" {
			g = 0
		}
		if g < 0 || g > 100 || math.IsNaN(amt) || math.Abs(amt) > 1e9 {
			return nil, errors.New("Check the amount and GST % of " + label + ".")
		}
		out = append(out, map[string]any{"label": label, "amt": r2(amt), "when": when, "gst": g})
	}
	return out, nil
}

func hEmergency(w http.ResponseWriter, r *http.Request, u *User) {
	if r.Method != http.MethodPost {
		fail(w, 405, "Use POST.")
		return
	}
	if !canEmergency(u) {
		fail(w, 403, "Only the Purchase manager, the Director (Procurement) or the administrator can enter an emergency purchase.")
		return
	}
	var q emgReq
	if !readJSON(w, r, &q, 1<<20) {
		return
	}
	q.Reason = clip(strings.TrimSpace(q.Reason), 500)
	q.RequestedBy = clip(strings.TrimSpace(q.RequestedBy), 120)
	q.QuoteRef = clip(strings.TrimSpace(q.QuoteRef), 120)
	q.Payment = clip(strings.TrimSpace(q.Payment), 200)
	q.Terms = clip(q.Terms, 6000)
	if !emgDateRe.MatchString(q.Date) {
		q.Date = time.Now().Format("2006-01-02")
	}
	if q.QuoteDate != "" && !emgDateRe.MatchString(q.QuoteDate) {
		q.QuoteDate = ""
	}
	if q.ExpectedDate != "" && !emgDateRe.MatchString(q.ExpectedDate) {
		q.ExpectedDate = ""
	}
	if q.Reason == "" {
		fail(w, 400, "Write why this is an emergency purchase.")
		return
	}
	if len(q.Lines) == 0 {
		fail(w, 400, "Add at least one item.")
		return
	}
	if q.Freight < 0 || q.DeliveryDays < 0 || math.Abs(q.RoundOff) > 1000 {
		fail(w, 400, "Check the freight, delivery days and round off.")
		return
	}
	charges, err := cleanCharges(q.Charges)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	for i := range q.Lines {
		l := &q.Lines[i]
		l.Desc, l.Spec, l.Unit = clip(strings.TrimSpace(l.Desc), 200), clip(strings.TrimSpace(l.Spec), 200), clip(strings.TrimSpace(l.Unit), 20)
		l.HSN, l.Note = clip(strings.TrimSpace(l.HSN), 12), clip(strings.TrimSpace(l.Note), 300)
		if l.Desc == "" {
			fail(w, 400, fmt.Sprintf("Enter the item on line %d.", i+1))
			return
		}
		if l.Unit == "" {
			l.Unit = "Nos"
		}
		if !(l.Qty > 0) || !(l.Rate > 0) || l.GST < 0 || l.GST > 100 {
			fail(w, 400, "Check the quantity, rate and GST % of "+l.Desc+".")
			return
		}
		if l.Category == "" {
			l.Category = "others"
		}
		if l.ItemKey == "" {
			l.ItemKey = keyOf(l.Desc, l.Spec, l.Unit)
		}
	}
	if q.IndentID == "" {
		for _, l := range q.Lines {
			if l.IndentID != "" && l.LineID != "" {
				q.IndentID = l.IndentID
				break
			}
		}
	}
	files := []any{}
	for _, f := range q.Files {
		if f = strings.TrimSpace(f); f != "" && len(files) < 10 {
			files = append(files, clip(f, 120))
		}
	}

	mu.Lock()
	defer mu.Unlock()
	var fromInd map[string]any
	if q.IndentID != "" {
		fromInd = docData("indents", q.IndentID)
		if fromInd == nil || fromInd["cancelled"] == true {
			fail(w, 400, "The demand was not found or is cancelled.")
			return
		}
		q.ProjectID = str(fromInd, "projectId")
	}
	// other demands of the same site bought on this one PO
	others := map[string]map[string]any{}
	lineInd := func(l emgLine) string {
		if l.IndentID != "" && l.LineID != "" {
			return l.IndentID
		}
		return q.IndentID
	}
	if fromInd != nil {
		for _, l := range q.Lines {
			iid := lineInd(l)
			if iid == q.IndentID || others[iid] != nil {
				continue
			}
			x := docData("indents", iid)
			if x == nil || x["cancelled"] == true {
				fail(w, 400, "A demand of "+l.Desc+" was not found or is cancelled.")
				return
			}
			if str(x, "projectId") != q.ProjectID {
				fail(w, 400, "One emergency purchase is for one site: "+l.Desc+" is for another site. Enter a separate purchase for each site.")
				return
			}
			others[iid] = x
		}
	}
	p := docData("projects", q.ProjectID)
	if p == nil || p["active"] == false {
		fail(w, 400, "Choose the site.")
		return
	}
	if !inScope(u, q.ProjectID) {
		fail(w, 403, "This site is not one of the sites given to you.")
		return
	}
	v := docData("vendors", q.VendorID)
	if v == nil {
		fail(w, 400, "Choose a registered vendor.")
		return
	}
	now := time.Now().UnixMilli()
	indID, poID, ddID := "em"+randHex(6), "em"+randHex(6), "em"+randHex(6)
	vName := str(v, "name")
	// against an existing demand: its items must still be open
	demBy := map[string][]any{}
	mrOf := map[string]string{}
	if fromInd != nil {
		indID = q.IndentID
		demBy[indID] = append([]any{}, anyList(fromInd["lines"])...)
		mrOf[indID] = str(fromInd, "no")
		for id, x := range others {
			demBy[id] = append([]any{}, anyList(x["lines"])...)
			mrOf[id] = str(x, "no")
		}
		live := func(col, id string) bool { x := docData(col, id); return x != nil && str(x, "status") != "cancelled" }
		seen := map[string]bool{}
		for _, l := range q.Lines {
			if l.LineID == "" {
				continue
			}
			if seen[lineInd(l)+"|"+l.LineID] {
				fail(w, 400, l.Desc+" is entered twice.")
				return
			}
			seen[lineInd(l)+"|"+l.LineID] = true
			var dl map[string]any
			for _, x := range demBy[lineInd(l)] {
				if m, _ := x.(map[string]any); str(m, "id") == l.LineID {
					dl = m
				}
			}
			if dl == nil || str(dl, "status") == "rejected" {
				fail(w, 400, l.Desc+" is no longer on the demand.")
				return
			}
			if (str(dl, "poId") != "" && live("pos", str(dl, "poId"))) || (str(dl, "rfqId") != "" && live("rfqs", str(dl, "rfqId"))) || (str(dl, "transferId") != "" && live("dispatches", str(dl, "transferId"))) || dl["fromStock"] == true {
				fail(w, 400, l.Desc+" has already been ordered on the demand; refresh the page.")
				return
			}
			need, _ := dl["approvedQty"].(float64)
			if _, ok := dl["approvedQty"].(float64); !ok {
				need, _ = dl["qty"].(float64)
			}
			// 9.11.0: the PO may be for more or less than the demand, and in another unit
			_ = need
		}
	}
	var mrNo string
	if fromInd != nil {
		mrNo = str(fromInd, "no")
		for _, l := range q.Lines {
			if n := mrOf[lineInd(l)]; n != "" && !strings.Contains(", "+mrNo+", ", ", "+n+", ") {
				mrNo += ", " + n
			}
		}
	} else {
		mrNo = nextNo("MR")
	}
	if q.CompanyID == "main" {
		q.CompanyID = ""
	}
	if q.CompanyID != "" && companyDoc(q.CompanyID) == nil {
		fail(w, 400, "Choose the company the PO is issued from.")
		return
	}
	poNo, ddNo := nextNo(poPrefix(q.CompanyID)), nextNo("DD")
	payment := firstNonEmpty(q.Payment, str(v, "payment"))

	var indLines, poLines, ddLines []any
	var emgNotes []string // quantities or units that differ from the demand
	for i, l := range q.Lines {
		lid, key := "em"+randHex(5), fmt.Sprintf("e%d", i+1)
		liid := indID
		if fromInd != nil && l.LineID != "" {
			liid = lineInd(l)
		}
		demLines := demBy[liid]
		if fromInd != nil && l.LineID != "" { // the demand's own item: ordered on this PO; a smaller quantity leaves the rest
			lid = l.LineID
			for j, x := range demLines {
				dl, _ := x.(map[string]any)
				if str(dl, "id") != lid {
					continue
				}
				nl := shallowCopy(dl)
				need, ok := dl["approvedQty"].(float64)
				if !ok {
					need, _ = dl["qty"].(float64)
				}
				var rest map[string]any
				du := strings.TrimSpace(str(dl, "unit"))
				unitChg := du != "" && !strings.EqualFold(du, strings.TrimSpace(l.Unit))
				switch {
				case unitChg:
					if nl["apprOrig"] == nil {
						nl["apprOrig"] = map[string]any{"desc": dl["desc"], "spec": dl["spec"], "unit": dl["unit"], "qty": dl["qty"], "category": dl["category"]}
					}
					nl["unit"] = l.Unit
					nl["chgBy"], nl["chgByName"], nl["chgAt"] = u.ID, u.Name, now
					nl["chgNote"] = fmt.Sprintf("Ordered as %g %s on emergency PO %s (demand %g %s)", l.Qty, l.Unit, poNo, need, du)
					emgNotes = append(emgNotes, fmt.Sprintf("%s: demand %g %s, ordered %g %s", l.Desc, need, du, l.Qty, l.Unit))
				case l.Qty > need+1e-9:
					emgNotes = append(emgNotes, fmt.Sprintf("%s: demand %g %s, ordered %g %s (%g more)", l.Desc, need, du, l.Qty, du, math.Round((l.Qty-need)*1000)/1000))
				case l.Qty < need-1e-9 && l.CloseRest:
					emgNotes = append(emgNotes, fmt.Sprintf("%s: demand %g %s, ordered %g %s, no balance", l.Desc, need, du, l.Qty, du))
				}
				if !unitChg && !l.CloseRest && l.Qty < need-1e-9 {
					rest = shallowCopy(dl)
					for _, k := range []string{"buyVia", "buyViaBy", "buyViaByName", "buyViaAt", "buyViaNote", "poId", "poNo", "poAt", "vendorName", "expectedDate", "orderedQty"} {
						delete(rest, k)
					}
					rq := math.Round((need-l.Qty)*1000) / 1000
					rest["id"], rest["qty"], rest["approvedQty"], rest["splitFrom"] = "em"+randHex(5), rq, rq, lid
					rest["siteNote"] = strings.TrimPrefix(str(dl, "siteNote")+" · Balance after emergency purchase "+poNo, " · ")
				}
				if str(nl, "status") != "approved" {
					nl["status"], nl["approvedAt"], nl["decidedBy"], nl["decidedByName"] = "approved", now, u.ID, u.Name
				}
				nl["approvedQty"], nl["poId"], nl["poNo"], nl["poAt"], nl["vendorName"], nl["expectedDate"], nl["orderedQty"] = l.Qty, poID, poNo, now, vName, q.ExpectedDate, l.Qty
				nl["emergencyPo"] = true
				demLines[j] = nl
				if rest != nil {
					demLines = append(demLines[:j+1], append([]any{rest}, demLines[j+1:]...)...)
				}
				break
			}
		} else if fromInd != nil { // an extra item added to the demand by the emergency purchase
			demLines = append(demLines, map[string]any{"id": lid, "desc": l.Desc, "spec": l.Spec, "qty": l.Qty, "unit": l.Unit, "category": l.Category, "catSrc": "manual",
				"siteNote": "Added with emergency purchase " + poNo, "photo": "", "status": "approved", "approvedQty": l.Qty, "approvedAt": now, "approvalNote": "Emergency purchase by HQ",
				"decidedBy": u.ID, "decidedByName": u.Name, "poId": poID, "poNo": poNo, "poAt": now, "vendorName": vName, "expectedDate": q.ExpectedDate, "orderedQty": l.Qty, "emergencyPo": true})
		}
		if fromInd != nil {
			demBy[liid] = demLines
			src := map[string]any{"indentId": liid, "lineId": lid, "projectId": q.ProjectID, "qty": l.Qty, "mrNo": mrOf[liid]}
			poLines = append(poLines, map[string]any{"key": key, "desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "cat": l.Category, "qty": l.Qty, "rate": l.Rate, "gst": l.GST,
				"hsn": l.HSN, "itemKey": l.ItemKey, "srcs": []any{src}, "disc": discOf(l), "listRate": listOf(l)})
			ddLines = append(ddLines, map[string]any{"poKey": key, "itemKey": l.ItemKey, "desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "cat": l.Category, "qty": l.Qty,
				"indentId": liid, "lineId": lid, "mrNo": mrOf[liid], "recvQty": nil})
			continue
		}
		indLines = append(indLines, map[string]any{"id": lid, "desc": l.Desc, "spec": l.Spec, "qty": l.Qty, "unit": l.Unit, "category": l.Category, "catSrc": "manual",
			"siteNote": l.Note, "photo": "", "status": "approved", "approvedQty": l.Qty, "approvedAt": now, "approvalNote": "Emergency purchase by HQ",
			"decidedBy": u.ID, "decidedByName": u.Name, "poId": poID, "poNo": poNo, "poAt": now, "vendorName": vName, "expectedDate": q.ExpectedDate, "orderedQty": l.Qty})
		src := map[string]any{"indentId": indID, "lineId": lid, "projectId": q.ProjectID, "qty": l.Qty, "mrNo": mrNo}
		poLines = append(poLines, map[string]any{"key": key, "desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "cat": l.Category, "qty": l.Qty, "rate": l.Rate, "gst": l.GST,
			"hsn": l.HSN, "itemKey": l.ItemKey, "srcs": []any{src}, "disc": discOf(l), "listRate": listOf(l)})
		ddLines = append(ddLines, map[string]any{"poKey": key, "itemKey": l.ItemKey, "desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "cat": l.Category, "qty": l.Qty,
			"indentId": indID, "lineId": lid, "mrNo": mrNo, "recvQty": nil})
	}
	emg := map[string]any{"poId": poID, "poNo": poNo, "vendorId": q.VendorID, "vendorName": vName, "quoteRef": q.QuoteRef, "quoteDate": q.QuoteDate,
		"reason": q.Reason, "by": u.ID, "byName": u.Name, "at": now}

	if fromInd != nil {
		all := map[string]map[string]any{indID: fromInd}
		for id, x := range others {
			all[id] = x
		}
		for id, x := range all {
			nd := shallowCopy(x)
			nd["lines"] = demBy[id]
			rem := append([]any{}, anyList(x["hqRemarks"])...)
			txt := "Emergency purchase " + poNo + " from " + vName + ": " + q.Reason
			if len(emgNotes) > 0 {
				txt += " · Changed from the demand: " + strings.Join(emgNotes, "; ")
			}
			nd["hqRemarks"] = append(rem, map[string]any{"id": randHex(6), "text": txt, "action": "Emergency purchase", "at": now, "name": u.Name})
			putDocLocked("indents", id, nd)
		}
	} else {
		putDocLocked("indents", indID, map[string]any{"no": mrNo, "projectId": q.ProjectID, "date": q.Date, "requiredBy": q.Date, "priority": "Emergency", "emergency": emg,
			"requestedBy": q.RequestedBy, "remarks": q.Reason, "createdBy": u.ID, "createdByName": u.Name, "raisedByHQ": true, "at": now, "lines": indLines})
	}

	po := map[string]any{"no": poNo, "rfqId": "", "rfqNo": "", "emergency": true, "fromDemand": fromInd != nil, "indentId": indID, "mrNo": mrNo, "quoteRef": q.QuoteRef, "quoteDate": q.QuoteDate,
		"quoteFiles": files, "emergencyReason": q.Reason, "vendorId": q.VendorID, "vendorName": vName, "date": q.Date, "deliveryMode": "site",
		"deliveryDays": "", "payment": payment, "freight": r2(q.Freight), "charges": charges, "roundOff": r2(q.RoundOff), "roundAuto": q.RoundAuto,
		"terms": q.Terms, "lines": poLines, "received": map[string]any{}, "status": "issued", "at": now, "createdBy": u.ID, "createdByName": u.Name,
		"payMode": payModeOf(q.PayMode), "payRef": trimTo(q.PayRef, 60)}
	if q.CompanyID != "" {
		po["companyId"] = q.CompanyID
	}
	if q.DeliveryDays > 0 {
		po["deliveryDays"] = q.DeliveryDays
	}
	if poApprovalOn() {
		if can(u, "po_approve") && u.Sign != "" {
			// entered by the Director (Procurement) himself: his entry is his approval
			po["approval"] = map[string]any{"status": "approved", "by": u.ID, "byName": u.Name, "designation": firstNonEmpty(u.Designation, "Director (Procurement)"),
				"sign": u.Sign, "at": now, "remark": "Emergency purchase entered and approved by the approver", "since": now}
		} else {
			po["approval"] = map[string]any{"status": "pending", "since": now}
		}
	}
	putDocLocked("pos", poID, po)

	dd := map[string]any{"no": ddNo, "type": "direct", "emergency": true, "projectId": q.ProjectID, "poId": poID, "poNo": poNo, "vendorName": vName, "date": q.Date,
		"expectedDate": q.ExpectedDate, "status": "ordered", "at": now, "lines": ddLines}
	if q.Shipped {
		dd["status"], dd["shippedAt"] = "in_transit", now
		dd["vehicle"], dd["driver"], dd["lrNo"] = clip(q.Vehicle, 40), clip(q.Driver, 80), clip(q.LrNo, 60)
	}
	putDocLocked("dispatches", ddID, dd)

	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "pos", ID: poID, Op: "set", Ref: poNo,
		Keys: "emergency purchase · " + mrNo + " · " + ddNo + " · " + str(p, "code")})
	if err := saveLocked(); err != nil {
		fail(w, 500, "The server could not save to disk: "+err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "indentId": indID, "mrNo": mrNo, "poId": poID, "poNo": poNo, "dispatchId": ddID, "ddNo": ddNo,
		"approval": str(func() map[string]any { a, _ := po["approval"].(map[string]any); return a }(), "status")})
}

// An emergency demand (MR) exists only for its own emergency PO. When that PO
// is cancelled (for example after the Director sent it back and a corrected
// emergency purchase was entered instead), the MR is cancelled with it, so it
// no longer shows as an open demand in the Demand inbox next to the new one.
// It is left alone if any of its items was sourced again on another live
// RFQ, PO or transfer, or if material already reached the site.
func emgCancelIndentLocked(poID string, po map[string]any, byName string, now int64) (string, bool) {
	if po == nil || po["emergency"] != true || str(po, "status") != "cancelled" {
		return "", false
	}
	indID := str(po, "indentId")
	ind := docData("indents", indID)
	if ind == nil || ind["cancelled"] == true {
		return "", false
	}
	if emg, _ := ind["emergency"].(map[string]any); emg == nil || str(emg, "poId") != poID {
		return "", false
	}
	live := func(col, id string) bool {
		x := docData(col, id)
		return x != nil && str(x, "status") != "cancelled"
	}
	for _, l := range subList(ind, "lines") {
		if p := str(l, "poId"); p != "" && p != poID && live("pos", p) {
			return "", false
		}
		if r := str(l, "rfqId"); r != "" && live("rfqs", r) {
			return "", false
		}
		if t := str(l, "transferId"); t != "" && live("dispatches", t) {
			return "", false
		}
	}
	for _, d := range st.Cols["dispatches"] {
		if d == nil || d.Deleted || str(d.Data, "poId") != poID {
			continue
		}
		if s := str(d.Data, "status"); s == "delivered" || s == "short" {
			return "", false
		}
	}
	nd := shallowCopy(ind)
	nd["cancelled"], nd["cancelledAt"], nd["cancelledByName"] = true, now, byName
	nd["cancelReason"] = "Emergency PO " + str(po, "no") + " was cancelled"
	nd["emgPoCancelled"] = true
	putDocLocked("indents", indID, nd)
	return str(ind, "no"), true
}

// emgTidyLocked runs at start-up: emergency demands whose PO was cancelled
// before this rule existed are cancelled now.
func emgTidyLocked() int {
	n := 0
	now := time.Now().UnixMilli()
	for id, d := range st.Cols["pos"] {
		if d == nil || d.Deleted {
			continue
		}
		if _, ok := emgCancelIndentLocked(id, d.Data, "ProcureHub (PO cancelled)", now); ok {
			n++
		}
	}
	return n
}

// discount on a line (9.27.0): kept with the line only when there is one
func discOf(l emgLine) any {
	if l.Disc > 0 && l.Disc < 100 {
		return r2(l.Disc)
	}
	return nil
}

func listOf(l emgLine) any {
	if l.Disc > 0 && l.Disc < 100 && l.ListRate > 0 {
		return l.ListRate
	}
	return nil
}

// how the vendor is paid
func payModeOf(s string) string {
	switch s {
	case "NEFT", "RTGS", "UPI", "Cheque", "Cash", "Credit", "Card", "IMPS":
		return s
	}
	return ""
}

func trimTo(s string, n int) string {
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

package main

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"
)

// Clean-up of demands (9.80.0) — available for 30 days only, until cleanupUntil, so that old
// demands, stocks and vendor dues can be brought up to date once. The administrator and the purchase
// manager (po_approve / po_issue) can:
//   - mark items of a demand as done (closed), whatever stage they are in — in transit, dispatched but
//     not received, PO in progress …;
//   - mark items as bought from a vendor at given rates: a purchase order is made (approved) and the
//     material is sent to the site as a vendor delivery; it counts in the vendor's account. The site is
//     told and accepts it either as new material (it enters the store) or as material already in the
//     store (entered earlier as initial stock — it is not added again);
//   - delete a demand on which nothing has been ordered yet.
const cleanupUntil = "2027-01-20"

func cleanupOpen() bool { return time.Now().In(istZone()).Format("2006-01-02") <= cleanupUntil }

func istZone() *time.Location {
	if l, err := time.LoadLocation("Asia/Kolkata"); err == nil {
		return l
	}
	return time.FixedZone("IST", 5*3600+1800)
}

func cleanupMay(u *User) error {
	if !cleanupOpen() {
		return errors.New("The demand clean-up tools were available until " + cleanupUntil + " and are now closed.")
	}
	if isAdmin(u) || can(u, "po_approve") || can(u, "po_issue") {
		return nil
	}
	return errors.New("Only the administrator or the purchase manager can do this.")
}

// a line on which something has been ordered or moved
func lineBusy(l map[string]any) bool {
	for _, k := range []string{"poId", "poNo", "rfqId", "rfqNo", "transferId", "fromStock", "boughtCash", "cashId", "emgPo", "jwVendor"} {
		if v, ok := l[k]; ok && v != nil && v != "" && v != false {
			return true
		}
	}
	return false
}

func hDemandClose(w http.ResponseWriter, r *http.Request, u *User) {
	var q struct {
		ID      string   `json:"id"`
		LineIDs []string `json:"lineIds"`
		Reason  string   `json:"reason"`
	}
	if !readJSON(w, r, &q, 1<<16) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if err := cleanupMay(u); err != nil {
		fail(w, 403, err.Error())
		return
	}
	ind := docData("indents", q.ID)
	if ind == nil {
		fail(w, 404, "Demand not found.")
		return
	}
	reason := clip(strings.TrimSpace(q.Reason), 300)
	if reason == "" {
		fail(w, 400, "Write why the items are marked done.")
		return
	}
	want := map[string]bool{}
	for _, id := range q.LineIDs {
		want[id] = true
	}
	now := time.Now().UnixMilli()
	n := 0
	var ls []any
	for _, l := range subList(ind, "lines") {
		l2 := shallowCopy(l)
		if want[str(l, "id")] && str(l, "status") != "rejected" && l["hqClosed"] == nil {
			l2["hqClosed"] = map[string]any{"by": u.ID, "byName": u.Name, "at": now, "reason": reason}
			n++
		}
		ls = append(ls, l2)
	}
	if n == 0 {
		fail(w, 400, "Tick the items to mark done.")
		return
	}
	ind2 := shallowCopy(ind)
	ind2["lines"] = ls
	putDocLocked("indents", q.ID, ind2)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "indents", ID: str(ind, "no"), Op: "update", Ref: str(ind, "no"), Keys: fmt.Sprintf("%d item(s) marked done: %s", n, reason)})
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "n": n})
}

func hDemandDelete(w http.ResponseWriter, r *http.Request, u *User) {
	var q struct {
		ID     string `json:"id"`
		Reason string `json:"reason"`
	}
	if !readJSON(w, r, &q, 1<<14) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if err := cleanupMay(u); err != nil {
		fail(w, 403, err.Error())
		return
	}
	ind := docData("indents", q.ID)
	if ind == nil {
		fail(w, 404, "Demand not found.")
		return
	}
	for _, l := range subList(ind, "lines") {
		if lineBusy(l) {
			fail(w, 400, "Something on this demand is already ordered or being moved ("+str(l, "desc")+"); it cannot be deleted. Mark it done instead.")
			return
		}
	}
	for _, d := range st.Cols["dispatches"] {
		if d.Deleted || d.Data == nil || str(d.Data, "status") == "cancelled" {
			continue
		}
		for _, l := range subList(d.Data, "lines") {
			if str(l, "indentId") == q.ID {
				fail(w, 400, "Material has been sent against this demand; it cannot be deleted. Mark it done instead.")
				return
			}
		}
	}
	now := time.Now().UnixMilli()
	delDocLocked("indents", q.ID)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "indents", ID: str(ind, "no"), Op: "delete", Ref: str(ind, "no"), Keys: "demand deleted (clean-up): " + clip(q.Reason, 200)})
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true})
}

func hDemandBought(w http.ResponseWriter, r *http.Request, u *User) {
	var q struct {
		ID       string `json:"id"`
		VendorID string `json:"vendorId"`
		NewVend  bool   `json:"newVendor"`
		Vendor   string `json:"vendor"`
		Gstin    string `json:"gstin"`
		Phone    string `json:"phone"`
		BillNo   string `json:"billNo"`
		BillDate string `json:"billDate"`
		Date     string `json:"date"`
		Remark   string `json:"remark"`
		Freight  float64
		Lines    []struct {
			LineID  string  `json:"lineId"`
			Qty     float64 `json:"qty"`
			Rate    float64 `json:"rate"`
			Gst     float64 `json:"gst"`
			ItemKey string  `json:"itemKey"`
			Cat     string  `json:"cat"`
		} `json:"lines"`
	}
	if !readJSON(w, r, &q, 1<<17) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if err := cleanupMay(u); err != nil {
		fail(w, 403, err.Error())
		return
	}
	ind := docData("indents", q.ID)
	if ind == nil {
		fail(w, 404, "Demand not found.")
		return
	}
	if !dateRe.MatchString(q.Date) {
		q.Date = time.Now().In(istZone()).Format("2006-01-02")
	}
	if q.BillDate != "" && !dateRe.MatchString(q.BillDate) {
		q.BillDate = ""
	}
	// the vendor
	vid := q.VendorID
	var v map[string]any
	if vid != "" {
		if v = docData("vendors", vid); v == nil {
			fail(w, 400, "Choose the vendor.")
			return
		}
	} else if q.NewVend {
		name := strings.TrimSpace(q.Vendor)
		if name == "" {
			fail(w, 400, "Enter the vendor's name.")
			return
		}
		for _, d := range st.Cols["vendors"] {
			if !d.Deleted && d.Data != nil && strings.EqualFold(strings.TrimSpace(str(d.Data, "name")), name) {
				fail(w, 400, name+" is already a vendor — choose it from the list.")
				return
			}
		}
		vid = "v" + randHex(8)
		v = map[string]any{"name": clip(name, 200), "gstin": strings.ToUpper(clip(strings.TrimSpace(q.Gstin), 20)), "phone": clip(strings.TrimSpace(q.Phone), 30), "email": "", "address": "",
			"city": "", "contact": "", "categories": []any{}, "payment": "", "at": time.Now().UnixMilli(), "addedFrom": "demand clean-up " + str(ind, "no"), "createdBy": u.ID}
		putDocLocked("vendors", vid, v)
	} else {
		fail(w, 400, "Choose the vendor.")
		return
	}
	byID := map[string]map[string]any{}
	for _, l := range subList(ind, "lines") {
		byID[str(l, "id")] = l
	}
	now := time.Now().UnixMilli()
	poID, dID := "po"+randHex(8), "cb"+randHex(8)
	poNo := nextNo("PO")
	var poLines, dLines []any
	done := map[string]bool{}
	for i, x := range q.Lines {
		l := byID[x.LineID]
		if l == nil || done[x.LineID] {
			continue
		}
		if str(l, "status") == "rejected" || lineBusy(l) || l["hqClosed"] != nil {
			fail(w, 400, str(l, "desc")+" is already ordered, closed or rejected.")
			return
		}
		if !(x.Qty > 0) || x.Qty > 1e9 || math.IsNaN(x.Qty) {
			fail(w, 400, "Enter the quantity of "+str(l, "desc")+".")
			return
		}
		if !(x.Rate > 0) || x.Rate > 1e9 || math.IsNaN(x.Rate) {
			fail(w, 400, "Enter the rate of "+str(l, "desc")+".")
			return
		}
		if x.Gst < 0 || x.Gst > 40 {
			fail(w, 400, "GST of "+str(l, "desc")+" looks wrong.")
			return
		}
		done[x.LineID] = true
		k := fmt.Sprintf("L%d", i+1)
		ik := firstNonEmpty(x.ItemKey, str(l, "itemKey"))
		cat := firstNonEmpty(x.Cat, str(l, "cat"), str(l, "category"), "others")
		poLines = append(poLines, map[string]any{"key": k, "desc": str(l, "desc"), "spec": str(l, "spec"), "unit": str(l, "unit"), "cat": cat, "qty": x.Qty, "rate": x.Rate, "gst": x.Gst, "hsn": "", "itemKey": ik,
			"srcs": []any{map[string]any{"indentId": q.ID, "lineId": x.LineID, "projectId": str(ind, "projectId"), "qty": x.Qty}}})
		dLines = append(dLines, map[string]any{"poKey": k, "indentId": q.ID, "lineId": x.LineID, "desc": str(l, "desc"), "spec": str(l, "spec"), "unit": str(l, "unit"), "cat": cat, "itemKey": ik, "qty": x.Qty})
	}
	if len(poLines) == 0 {
		fail(w, 400, "Tick the items bought and enter their rates.")
		return
	}
	remark := clip(strings.TrimSpace(q.Remark), 300)
	pid := str(ind, "projectId")
	po := map[string]any{"no": poNo, "vendorId": vid, "vendorName": str(v, "name"), "date": q.Date, "deliveryMode": "site", "deliveryDays": "", "payment": str(v, "payment"), "freight": math.Max(0, q.Freight),
		"charges": []any{}, "roundAuto": true, "terms": "", "lines": poLines, "received": map[string]any{}, "status": "issued", "closeBuy": true, "projectId": pid, "billNo": clip(q.BillNo, 60),
		"remarks":  "Bought against demand " + str(ind, "no") + " — entered by HQ while bringing records up to date" + map[bool]string{true: ". " + remark, false: "."}[remark != ""],
		"approval": map[string]any{"status": "approved", "by": u.ID, "byName": u.Name, "designation": firstNonEmpty(u.Designation, "Purchase"), "sign": u.Sign, "at": now, "remark": remark},
		"at":       now, "createdBy": u.ID, "createdByName": u.Name}
	putDocLocked("pos", poID, po)
	putDocLocked("dispatches", dID, map[string]any{"no": nextNo("DD"), "type": "direct", "closeBuy": true, "poId": poID, "poNo": poNo, "projectId": pid, "storeId": "main", "status": "in_transit",
		"vendorId": vid, "vendorName": str(v, "name"), "vendorInvoice": clip(q.BillNo, 60), "billDate": q.BillDate, "date": q.Date, "lines": dLines,
		"note": "Bought from " + str(v, "name") + " (entered by HQ). Accept it as new material, or as material already in your store.", "at": now, "createdBy": u.ID, "createdByName": u.Name})
	var ls []any
	for _, l := range subList(ind, "lines") {
		l2 := shallowCopy(l)
		if done[str(l, "id")] {
			l2["poId"], l2["poNo"], l2["closeBuy"] = poID, poNo, true
			if str(l, "status") == "" || str(l, "status") == "pending" || str(l, "status") == "hold" {
				l2["status"] = "approved"
			}
		}
		ls = append(ls, l2)
	}
	ind2 := shallowCopy(ind)
	ind2["lines"] = ls
	putDocLocked("indents", q.ID, ind2)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "pos", ID: poNo, Op: "set", Ref: poNo, Keys: "bought against " + str(ind, "no") + " (clean-up) from " + str(v, "name")})
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "poNo": poNo, "poId": poID})
}

// the site accepts material bought by HQ: as new (into the store) or as already in the store
func hDemandAccept(w http.ResponseWriter, r *http.Request, u *User) {
	var q struct {
		ID      string `json:"id"`
		Already bool   `json:"already"`
		Note    string `json:"note"`
	}
	if !readJSON(w, r, &q, 1<<14) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	x := docData("dispatches", q.ID)
	if x == nil || x["closeBuy"] != true {
		fail(w, 404, "Delivery not found.")
		return
	}
	pid := str(x, "projectId")
	if !noPoMayReceive(u, pid) {
		fail(w, 403, "Only the site can accept this material.")
		return
	}
	if str(x, "status") != "in_transit" {
		fail(w, 400, "This material is already accepted.")
		return
	}
	now := time.Now().UnixMilli()
	x2 := shallowCopy(x)
	var ls []any
	for _, l := range subList(x, "lines") {
		l2 := shallowCopy(l)
		l2["recvQty"] = fnum(l["qty"])
		ls = append(ls, l2)
	}
	x2["lines"], x2["status"], x2["receivedAt"], x2["receivedOn"], x2["receivedBy"], x2["receivedByName"] = ls, "delivered", now, time.Now().In(istZone()).Format("2006-01-02"), u.ID, u.Name
	if q.Already {
		x2["stockAlready"] = true // already counted in the store as initial stock — not added again
	}
	if n := strings.TrimSpace(q.Note); n != "" {
		x2["siteRemarks"] = clip(n, 300)
	}
	putDocLocked("dispatches", q.ID, x2)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "dispatches", ID: str(x, "no"), Op: "update", Ref: str(x, "no"), Keys: map[bool]string{true: "accepted — already in store", false: "accepted into store"}[q.Already]})
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true})
}

// remove one item still left on a demand (9.80.1). Not yet ordered: it is deleted from the demand
// (kept as "Deleted by …"). Already on a PO / transfer: it is closed on the demand as removed; the PO or
// transfer itself is not changed.
func hDemandRemoveLine(w http.ResponseWriter, r *http.Request, u *User) {
	var q struct {
		ID     string `json:"id"`
		LineID string `json:"lineId"`
		Reason string `json:"reason"`
	}
	if !readJSON(w, r, &q, 1<<14) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if !(isAdmin(u) || can(u, "po_approve") || can(u, "po_issue") || can(u, "demands_approve")) || isViewer(u) {
		fail(w, 403, "Only the administrator or the purchase manager can remove an item.")
		return
	}
	ind := docData("indents", q.ID)
	if ind == nil {
		fail(w, 404, "Demand not found.")
		return
	}
	reason := clip(strings.TrimSpace(q.Reason), 300)
	if reason == "" {
		fail(w, 400, "Write why the item is removed.")
		return
	}
	now := time.Now().UnixMilli()
	found := false
	var ls []any
	for _, l := range subList(ind, "lines") {
		l2 := shallowCopy(l)
		if str(l, "id") == q.LineID && str(l, "status") != "rejected" && l["hqClosed"] == nil {
			found = true
			if lineBusy(l) {
				l2["hqClosed"] = map[string]any{"by": u.ID, "byName": u.Name, "at": now, "reason": reason, "removed": true}
			} else {
				l2["status"], l2["deletedBy"], l2["deletedAt"], l2["deleteReason"] = "rejected", u.Name, now, reason
			}
		}
		ls = append(ls, l2)
	}
	if !found {
		fail(w, 400, "That item is already done or removed.")
		return
	}
	ind2 := shallowCopy(ind)
	ind2["lines"] = ls
	putDocLocked("indents", q.ID, ind2)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "indents", ID: str(ind, "no"), Op: "update", Ref: str(ind, "no"), Keys: "item removed: " + reason})
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true})
}

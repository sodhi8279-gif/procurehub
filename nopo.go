package main

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"
)

// Material received at a site WITHOUT a purchase order (9.79.0) — bought on a verbal order.
//
// At the site the storekeeper / project manager receives it with "Received without PO": the vendor's
// name (and GSTIN, phone), the bill number, date and photo, and every item with quantity, rate and GST
// as on the bill. It goes into the site store at once as a vendor delivery (DD/…, noPo) and waits at
// HQ. The administrator or the purchase manager (po_approve / po_issue) checks it: on approval a
// purchase order is made for that vendor on the date of receipt (approved, marked "against material
// received without PO"), the delivery is joined to it, and so it counts in the vendor's account.
// A rejection keeps the material in the site store (it is physically there) and records why.

type noPoLine struct {
	Desc    string  `json:"desc"`
	Spec    string  `json:"spec"`
	Unit    string  `json:"unit"`
	Cat     string  `json:"cat"`
	ItemKey string  `json:"itemKey"`
	Qty     float64 `json:"qty"`
	Rate    float64 `json:"rate"`
	Gst     float64 `json:"gst"`
	Hsn     string  `json:"hsn"`
}

func noPoLines(in []noPoLine) ([]any, error) {
	if len(in) == 0 || len(in) > 200 {
		return nil, errors.New("Add the items received.")
	}
	var out []any
	for i, l := range in {
		d := strings.TrimSpace(l.Desc)
		if d == "" {
			return nil, fmt.Errorf("Line %d: enter the item.", i+1)
		}
		if !(l.Qty > 0) || l.Qty > 1e9 || math.IsNaN(l.Qty) {
			return nil, errors.New("Enter the quantity of " + d + ".")
		}
		if !(l.Rate >= 0) || l.Rate > 1e9 || math.IsNaN(l.Rate) {
			return nil, errors.New("Enter the rate of " + d + " as on the bill.")
		}
		if l.Gst < 0 || l.Gst > 40 {
			return nil, errors.New("GST of " + d + " looks wrong.")
		}
		k := fmt.Sprintf("N%d", i+1)
		out = append(out, map[string]any{"key": k, "poKey": k, "desc": clip(d, 200), "spec": clip(strings.TrimSpace(l.Spec), 200), "unit": firstNonEmpty(strings.TrimSpace(l.Unit), "Nos"),
			"cat": firstNonEmpty(l.Cat, "others"), "itemKey": l.ItemKey, "qty": l.Qty, "recvQty": l.Qty, "rate": l.Rate, "gst": l.Gst, "hsn": clip(strings.TrimSpace(l.Hsn), 20)})
	}
	return out, nil
}

func noPoMayReceive(u *User, pid string) bool {
	if isAdmin(u) {
		return true
	}
	if u.Role == "site" {
		if u.ProjectID == pid {
			return true
		}
		for _, s := range u.Sites {
			if s == pid {
				return true
			}
		}
		return false
	}
	return can(u, "sitestock_edit") && inScope(u, pid)
}

func noPoMayDecide(u *User) bool { return isAdmin(u) || can(u, "po_approve") || can(u, "po_issue") }

func hNoPoReceive(w http.ResponseWriter, r *http.Request, u *User) {
	var q struct {
		ProjectID   string     `json:"projectId"`
		StoreID     string     `json:"storeId"`
		Vendor      string     `json:"vendor"`
		VendorID    string     `json:"vendorId"`
		Gstin       string     `json:"gstin"`
		Phone       string     `json:"phone"`
		BillNo      string     `json:"billNo"`
		BillDate    string     `json:"billDate"`
		Date        string     `json:"date"`
		Vehicle     string     `json:"vehicle"`
		OrderedBy   string     `json:"orderedBy"`
		Note        string     `json:"note"`
		Freight     float64    `json:"freight"`
		BillDocs    []any      `json:"billDocs"`
		Photos      []any      `json:"photos"`
		Lines       []noPoLine `json:"lines"`
		Designation string     `json:"designation"`
	}
	if !readJSON(w, r, &q, 1<<18) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	pid := q.ProjectID
	if u.Role == "site" && pid == "" {
		pid = u.ProjectID
	}
	if docData("projects", pid) == nil {
		fail(w, 400, "Choose the site.")
		return
	}
	if !noPoMayReceive(u, pid) {
		fail(w, 403, "You cannot receive material at this site.")
		return
	}
	vn := strings.TrimSpace(q.Vendor)
	if q.VendorID != "" {
		if v := docData("vendors", q.VendorID); v != nil {
			vn = firstNonEmpty(vn, str(v, "name"))
		} else {
			q.VendorID = ""
		}
	}
	if vn == "" {
		fail(w, 400, "Enter the vendor's name as on the bill.")
		return
	}
	if strings.TrimSpace(q.BillNo) == "" {
		fail(w, 400, "Enter the bill number.")
		return
	}
	if !dateRe.MatchString(q.Date) {
		q.Date = time.Now().Format("2006-01-02")
	}
	if q.BillDate != "" && !dateRe.MatchString(q.BillDate) {
		q.BillDate = ""
	}
	if len(q.BillDocs) == 0 {
		fail(w, 400, "Attach a photo of the vendor's bill.")
		return
	}
	if strings.TrimSpace(q.OrderedBy) == "" {
		fail(w, 400, "Write who gave the verbal order.")
		return
	}
	ls, err := noPoLines(q.Lines)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	now := time.Now().UnixMilli()
	id := "np" + randHex(8)
	no := nextNo("DD")
	doc := map[string]any{"no": no, "type": "direct", "noPo": true, "projectId": pid, "storeId": firstNonEmpty(q.StoreID, "main"), "status": "delivered",
		"vendorName": clip(vn, 200), "vendorId": q.VendorID, "vendorGstin": strings.ToUpper(clip(strings.TrimSpace(q.Gstin), 20)), "vendorPhone": clip(strings.TrimSpace(q.Phone), 30),
		"vendorInvoice": clip(strings.TrimSpace(q.BillNo), 60), "billDate": q.BillDate, "billDocs": q.BillDocs, "photos": q.Photos, "vehicle": clip(strings.TrimSpace(q.Vehicle), 40),
		"orderedBy": clip(strings.TrimSpace(q.OrderedBy), 120), "siteRemarks": clip(strings.TrimSpace(q.Note), 500), "freight": math.Max(0, q.Freight),
		"date": q.Date, "receivedOn": q.Date, "receivedAt": now, "receivedBy": u.ID, "receivedByName": u.Name, "receiverDesignation": clip(q.Designation, 60),
		"lines": ls, "nopo": map[string]any{"status": "pending", "since": now}, "at": now, "createdBy": u.ID, "createdByName": u.Name}
	putDocLocked("dispatches", id, doc)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "dispatches", ID: no, Op: "set", Ref: no, Keys: "received without PO from " + vn})
	if err := saveLocked(); err != nil {
		fail(w, 500, "The server could not save to disk: "+err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "id": id, "no": no})
}

func hNoPoDecide(w http.ResponseWriter, r *http.Request, u *User) {
	var q struct {
		ID       string     `json:"id"`
		Approve  bool       `json:"approve"`
		Remark   string     `json:"remark"`
		VendorID string     `json:"vendorId"`
		NewVend  bool       `json:"newVendor"`
		Vendor   string     `json:"vendor"`
		Gstin    string     `json:"gstin"`
		Phone    string     `json:"phone"`
		Lines    []noPoLine `json:"lines"` // corrected rates / GST, same order
		Company  string     `json:"companyId"`
	}
	if !readJSON(w, r, &q, 1<<18) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if !noPoMayDecide(u) {
		fail(w, 403, "Only the administrator or the purchase manager approves material received without a PO.")
		return
	}
	x := docData("dispatches", q.ID)
	if x == nil || x["noPo"] != true {
		fail(w, 404, "Receipt not found.")
		return
	}
	np, _ := x["nopo"].(map[string]any)
	if str(np, "status") != "pending" {
		fail(w, 400, "This receipt is already decided.")
		return
	}
	now := time.Now().UnixMilli()
	x2 := shallowCopy(x)
	remark := clip(strings.TrimSpace(q.Remark), 500)
	if !q.Approve {
		if remark == "" {
			fail(w, 400, "Write why it is rejected.")
			return
		}
		x2["nopo"] = map[string]any{"status": "rejected", "since": np["since"], "by": u.ID, "byName": u.Name, "at": now, "remark": remark}
		putDocLocked("dispatches", q.ID, x2)
		st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "dispatches", ID: str(x, "no"), Op: "update", Ref: str(x, "no"), Keys: "received without PO — rejected"})
		if err := saveLocked(); err != nil {
			fail(w, 500, err.Error())
			return
		}
		notifyLocked()
		writeJSON(w, 200, map[string]any{"ok": true})
		return
	}
	// the vendor: an existing one, or a new one from the bill
	vid := q.VendorID
	var v map[string]any
	if vid != "" {
		if v = docData("vendors", vid); v == nil {
			fail(w, 400, "Choose the vendor.")
			return
		}
	} else if q.NewVend {
		name := strings.TrimSpace(firstNonEmpty(q.Vendor, str(x, "vendorName")))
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
		v = map[string]any{"name": clip(name, 200), "gstin": strings.ToUpper(clip(strings.TrimSpace(firstNonEmpty(q.Gstin, str(x, "vendorGstin"))), 20)), "phone": clip(strings.TrimSpace(firstNonEmpty(q.Phone, str(x, "vendorPhone"))), 30),
			"email": "", "address": "", "city": "", "contact": "", "categories": []any{}, "payment": "", "at": now, "addedFrom": "received without PO " + str(x, "no"), "createdBy": u.ID}
		putDocLocked("vendors", vid, v)
	} else {
		fail(w, 400, "Choose the vendor, or add the vendor from the bill.")
		return
	}
	// lines: rates / GST as corrected at HQ (same items and quantities as received)
	src := subList(x, "lines")
	var poLines, dLines []any
	for i, l := range src {
		rate, gst := fnum(l["rate"]), fnum(l["gst"])
		if i < len(q.Lines) {
			if q.Lines[i].Rate >= 0 && !math.IsNaN(q.Lines[i].Rate) {
				rate = q.Lines[i].Rate
			}
			if q.Lines[i].Gst >= 0 && q.Lines[i].Gst <= 40 {
				gst = q.Lines[i].Gst
			}
		}
		k := firstNonEmpty(str(l, "key"), fmt.Sprintf("N%d", i+1))
		poLines = append(poLines, map[string]any{"key": k, "desc": str(l, "desc"), "spec": str(l, "spec"), "unit": str(l, "unit"), "cat": str(l, "cat"), "qty": fnum(l["recvQty"]), "rate": rate, "gst": gst,
			"hsn": str(l, "hsn"), "itemKey": str(l, "itemKey"), "srcs": []any{}})
		dl := shallowCopy(l)
		dl["rate"], dl["gst"], dl["poKey"] = rate, gst, k
		dLines = append(dLines, dl)
	}
	prefix := "PO"
	if q.Company != "" && q.Company != "main" {
		if c := docData("config", "main"); c != nil {
			for _, co := range anyList(c["companies"]) {
				if m, ok := co.(map[string]any); ok && str(m, "id") == q.Company {
					if code := strings.ToUpper(strings.TrimSpace(str(m, "code"))); code != "" && len(code) <= 6 {
						prefix = "PO-" + code
					}
				}
			}
		}
	}
	poID := "po" + randHex(8)
	poNo := nextNo(prefix)
	date := firstNonEmpty(str(x, "receivedOn"), str(x, "date"))
	po := map[string]any{"no": poNo, "vendorId": vid, "vendorName": str(v, "name"), "date": date, "deliveryMode": "site", "deliveryDays": "", "payment": str(v, "payment"),
		"freight": fnum(x["freight"]), "charges": []any{}, "roundAuto": true, "terms": "", "lines": poLines, "received": map[string]any{}, "status": "issued",
		"noPo": true, "noPoDispatch": q.ID, "noPoNo": str(x, "no"), "projectId": str(x, "projectId"), "verbalBy": str(x, "orderedBy"), "billNo": str(x, "vendorInvoice"),
		"remarks":  "Against material received at " + str(docData("projects", str(x, "projectId")), "name") + " without a purchase order (" + str(x, "no") + ", bill " + str(x, "vendorInvoice") + "), on a verbal order by " + str(x, "orderedBy") + ".",
		"approval": map[string]any{"status": "approved", "by": u.ID, "byName": u.Name, "designation": firstNonEmpty(u.Designation, "Purchase"), "sign": u.Sign, "at": now, "remark": remark, "since": np["since"]},
		"at":       now, "createdBy": u.ID, "createdByName": u.Name}
	if q.Company != "" && q.Company != "main" {
		po["companyId"] = q.Company
	}
	putDocLocked("pos", poID, po)
	x2["lines"], x2["poId"], x2["poNo"], x2["vendorId"], x2["vendorName"] = dLines, poID, poNo, vid, str(v, "name")
	x2["nopo"] = map[string]any{"status": "approved", "since": np["since"], "by": u.ID, "byName": u.Name, "at": now, "remark": remark, "poNo": poNo}
	putDocLocked("dispatches", q.ID, x2)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "pos", ID: poNo, Op: "set", Ref: poNo, Keys: "made from material received without PO " + str(x, "no")})
	if err := saveLocked(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "poId": poID, "poNo": poNo, "vendorId": vid})
}

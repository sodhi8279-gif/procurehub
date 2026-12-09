package main

import (
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"
)

func init() {
	permLabels["gate_addstock"] = "add material found in a store to its stock while issuing a gate pass"
}

// hGateAddOut (9.50.0): material lying in a store (HQ or a site) that was never entered in its stock
// is going out through the gate. In one step the gate executive
//  1. adds it to that store (existing stock, OS/…),
//  2. sends it out — to another site (HQ store challan DC/… or site-to-site transfer STI/…, in transit,
//     received there through Receive material) or, from a site, outside (repair, contractor, vendor …),
//  3. records the outward gate pass GO-…/… with the links.
func hGateAddOut(w http.ResponseWriter, r *http.Request, u *User) {
	type line struct {
		Desc    string  `json:"desc"`
		Spec    string  `json:"spec"`
		Unit    string  `json:"unit"`
		Qty     float64 `json:"qty"`
		ItemKey string  `json:"itemKey"`
		Cat     string  `json:"cat"`
	}
	var q struct {
		Series      string   `json:"series"`
		Gate        string   `json:"gate"`
		Date        string   `json:"date"`
		Time        string   `json:"time"`
		Dest        string   `json:"dest"` // site | outside
		ToProjectID string   `json:"toProjectId"`
		Party       string   `json:"party"`
		Vehicle     string   `json:"vehicle"`
		Driver      string   `json:"driver"`
		Phone       string   `json:"phone"`
		DocType     string   `json:"docType"`
		DocNo       string   `json:"docNo"`
		DocDate     string   `json:"docDate"`
		Returnable  bool     `json:"returnable"`
		RetDate     string   `json:"retDate"`
		Purpose     string   `json:"purpose"`
		Remarks     string   `json:"remarks"`
		Photos      []string `json:"photos"`
		Lines       []line   `json:"lines"`
	}
	if !readJSON(w, r, &q, 1<<20) {
		return
	}
	if u.Role != "hq" || !can(u, "gate") || !can(u, "gate_addstock") {
		fail(w, 403, "Only a gate executive with the right to add store material at the gate makes this gate pass.")
		return
	}
	mu.Lock()
	defer mu.Unlock()
	if gs := userGates(u); len(gs) > 0 && !containsStr(gs, q.Gate) {
		fail(w, 403, "You record entries only at "+gateNamesOf(gs)+".")
		return
	}
	hq := q.Gate == "HQ"
	var gateProj map[string]any
	if !hq {
		if gateProj = docData("projects", q.Gate); gateProj == nil {
			fail(w, 400, "Choose the gate.")
			return
		}
	}
	if !seriesRe.MatchString(q.Series) || !strings.HasPrefix(q.Series, "GO-") {
		fail(w, 400, "Choose the gate.")
		return
	}
	if !dateRe.MatchString(q.Date) {
		q.Date = time.Now().Format("2006-01-02")
	}
	party := strings.TrimSpace(q.Party)
	switch q.Dest {
	case "site":
		p := docData("projects", q.ToProjectID)
		if p == nil || q.ToProjectID == q.Gate {
			fail(w, 400, "Choose the site the material goes to.")
			return
		}
		party = firstNonEmpty(str(p, "name"), str(p, "code")) + " (site)"
	case "outside":
		if hq {
			fail(w, 400, "From the HQ store, material can be sent to a site here. For a vendor or repair, the store makes the return.")
			return
		}
		if party == "" {
			fail(w, 400, "Enter to whom the material goes.")
			return
		}
	default:
		fail(w, 400, "Choose where the material goes.")
		return
	}
	if len(q.Lines) == 0 || len(q.Lines) > 200 {
		fail(w, 400, "Add the items.")
		return
	}
	for i := range q.Lines {
		l := &q.Lines[i]
		l.Desc, l.Spec, l.Unit = clip(strings.TrimSpace(l.Desc), 200), clip(strings.TrimSpace(l.Spec), 200), clip(firstNonEmpty(strings.TrimSpace(l.Unit), "Nos"), 20)
		if l.Desc == "" || !(l.Qty > 0) || l.Qty > 1e9 || math.IsNaN(l.Qty) {
			fail(w, 400, "Enter the item and its quantity on every line.")
			return
		}
		l.Qty = math.Round(l.Qty*1000) / 1000
		if l.ItemKey = clip(l.ItemKey, 400); l.ItemKey == "" {
			l.ItemKey = strings.ToLower(l.Desc + "|" + l.Spec + "|" + l.Unit)
		}
		l.Cat = clip(firstNonEmpty(l.Cat, "others"), 40)
	}
	if q.Dest == "outside" && q.Returnable && !dateRe.MatchString(q.RetDate) {
		fail(w, 400, "Enter by when the material will come back.")
		return
	}
	now := time.Now().UnixMilli()
	gateName := "HQ"
	if !hq {
		gateName = firstNonEmpty(str(gateProj, "name"), str(gateProj, "code"))
	}
	osNo, goNo := nextNo("OS"), nextNo(q.Series)
	note := "Found in the store at the " + gateName + " gate and added before gate pass " + goNo

	// 1. into the store
	if hq {
		var gl []any
		for i, l := range q.Lines {
			gl = append(gl, map[string]any{"key": fmt.Sprintf("O%d", i+1), "itemKey": l.ItemKey, "desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "cat": l.Cat, "recv": l.Qty, "rej": 0.0, "acc": l.Qty})
		}
		putDocLocked("grns", "go"+randHex(6), map[string]any{"no": osNo, "poId": nil, "type": "opening", "date": q.Date, "party": "Existing stock (added at gate)", "remarks": note,
			"gateNo": goNo, "at": now, "by": u.ID, "byName": u.Name, "lines": gl})
	} else {
		for _, l := range q.Lines {
			putDocLocked("sitelog", "go"+randHex(6), map[string]any{"type": "opening", "projectId": q.Gate, "storeId": "main", "itemKey": l.ItemKey, "desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "cat": l.Cat,
				"qty": l.Qty, "date": q.Date, "reason": "Existing stock (added at gate)", "remarks": note, "batch": osNo, "gateNo": goNo, "at": now, "createdBy": u.ID, "createdByName": u.Name})
		}
	}
	// 2. out of it
	outNo, outID := "", ""
	var dl []any
	for _, l := range q.Lines {
		dl = append(dl, map[string]any{"itemKey": l.ItemKey, "desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "cat": l.Cat, "qty": l.Qty, "recvQty": nil})
	}
	vehicle, driver := strings.ToUpper(clip(strings.TrimSpace(q.Vehicle), 40)), clip(strings.TrimSpace(q.Driver), 80)
	switch {
	case q.Dest == "site" && hq:
		outNo, outID = nextNo("DC"), "go"+randHex(6)
		putDocLocked("dispatches", outID, map[string]any{"no": outNo, "type": "store", "projectId": q.ToProjectID, "date": q.Date, "vehicle": vehicle, "driver": driver, "note": "Sent through the HQ gate, " + goNo,
			"status": "in_transit", "shippedAt": now, "at": now, "free": true, "gateNo": goNo, "createdBy": u.ID, "createdByName": u.Name, "lines": dl})
	case q.Dest == "site":
		outNo, outID = nextNo("STI"), "go"+randHex(6)
		putDocLocked("dispatches", outID, map[string]any{"no": outNo, "type": "transfer", "fromProjectId": q.Gate, "fromStoreId": "main", "projectId": q.ToProjectID, "status": "in_transit",
			"date": q.Date, "vehicle": vehicle, "driver": driver, "note": "Sent through the " + gateName + " gate, " + goNo, "purpose": "Existing stock sent through the gate", "shippedAt": now, "at": now,
			"gateNo": goNo, "createdBy": u.ID, "createdByName": u.Name, "lines": dl})
	default: // outside, from a site store
		for _, l := range q.Lines {
			putDocLocked("sitelog", "go"+randHex(6), map[string]any{"type": "adjust", "projectId": q.Gate, "storeId": "main", "itemKey": l.ItemKey, "desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "cat": l.Cat,
				"qty": -l.Qty, "date": q.Date, "reason": "Sent out at the gate to " + party, "remarks": "Gate pass " + goNo, "gateNo": goNo, "at": now + 1, "createdBy": u.ID, "createdByName": u.Name})
		}
	}
	// 3. the gate pass
	var gl []any
	for _, l := range q.Lines {
		gl = append(gl, map[string]any{"desc": l.Desc, "spec": l.Spec, "unit": l.Unit, "qty": l.Qty, "itemKey": l.ItemKey})
	}
	var photos []any
	for i, p := range q.Photos {
		if i < 12 && p != "" {
			photos = append(photos, clip(p, 200))
		}
	}
	docType := firstNonEmpty(clip(q.DocType, 40), "Gate pass")
	g := map[string]any{"no": goNo, "gate": q.Gate, "dir": "out", "date": q.Date, "time": clip(q.Time, 5), "party": clip(party, 120), "vehicle": vehicle, "driver": driver, "phone": clip(q.Phone, 20),
		"docType": docType, "docNo": clip(q.DocNo, 60), "docDate": clip(q.DocDate, 10), "lines": gl, "remarks": clip(q.Remarks, 1000), "photos": photos,
		"addedToStore": true, "osNo": osNo, "by": u.ID, "byName": u.Name, "at": now}
	if q.Dest == "site" {
		g["toProjectId"] = q.ToProjectID
		if hq {
			g["dcId"], g["dcNo"] = outID, outNo
		} else {
			g["stiId"], g["stiNo"] = outID, outNo
		}
	}
	if q.Dest == "outside" && q.Returnable {
		g["returnable"], g["retDate"], g["purpose"] = true, q.RetDate, clip(q.Purpose, 200)
	}
	putDocLocked("gate", "go"+randHex(6), g)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "gate", ID: goNo, Op: "set", Ref: goNo,
		Keys: "added to store " + osNo + " and sent out" + map[bool]string{true: " · " + outNo, false: ""}[outNo != ""] + " · " + gateName + " gate"})
	if err := saveLocked(); err != nil {
		fail(w, 500, "The server could not save to disk: "+err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "no": goNo, "osNo": osNo, "outNo": outNo})
}

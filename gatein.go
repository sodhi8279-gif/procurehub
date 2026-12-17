package main

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"
)

// Gate → store in one step (9.73.0). An inward gate entry goes straight to the store of its gate; the
// storekeeper only presses Receive into store and the material is in stock:
//   - HQ gate, against a PO: a GRN against the PO (PO received quantities go up);
//   - HQ gate, anything else: a GRN of type "gate";
//   - a site / factory gate, a vendor delivery sent direct to it: that delivery is marked received;
//   - a site / factory gate, anything else: stock entries in its main store;
//   - a cash purchase: already in the store (it counts from the purchase), so only marked received.
// From the HQ store the storekeeper (or anyone with the store right) then issues material for use
// (hqissues, HI/…): it leaves the HQ store's stock. At a site the usual consumption report does that.

func init() {
	collections["hqissues"] = true
}

func gateRecvAllowed(u *User, gate string) bool {
	if isAdmin(u) {
		return true
	}
	if u.Role != "hq" {
		return false
	}
	if gate == "" || gate == "HQ" {
		return can(u, "store")
	}
	return (can(u, "store") || can(u, "sitestock_edit")) && inScope(u, gate)
}

func hGateReceive(w http.ResponseWriter, r *http.Request, u *User) {
	var q struct {
		ID    string `json:"id"`
		Lines []struct {
			ItemKey string `json:"itemKey"`
			Cat     string `json:"cat"`
		} `json:"lines"`
		Note   string `json:"note"`
		Legacy bool   `json:"legacy"` // marked "taken into store" before 9.73.0, never put in stock
	}
	if !readJSON(w, r, &q, 1<<18) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	g := docData("gate", q.ID)
	if g == nil {
		fail(w, 404, "Gate entry not found.")
		return
	}
	gate := firstNonEmpty(str(g, "gate"), "HQ")
	if !gateRecvAllowed(u, gate) {
		fail(w, 403, "Only the storekeeper of this gate's store (or the administrator) receives material into the store.")
		return
	}
	if str(g, "dir") != "in" || str(g, "status") == "cancelled" {
		fail(w, 400, "Only a live inward entry is received into the store.")
		return
	}
	legacy := fnum(g["storeAt"]) > 0 && str(g, "recvInto") == ""
	if fnum(g["storeAt"]) > 0 && !(q.Legacy && legacy) {
		fail(w, 400, "This entry is already in the store.")
		return
	}
	now := time.Now().UnixMilli()
	date := time.Now().Format("2006-01-02")
	gno := str(g, "no")
	lines := subList(g, "lines")
	keyOf := func(i int, l map[string]any) (string, string) {
		k, c := "", ""
		if i < len(q.Lines) {
			k, c = strings.TrimSpace(q.Lines[i].ItemKey), strings.TrimSpace(q.Lines[i].Cat)
		}
		if k == "" {
			k = itemKeyOf(l)
		}
		if c == "" {
			c = "others"
		}
		return k, c
	}
	var files []any
	for _, p := range anyList(g["photos"]) {
		files = append(files, p)
	}
	for _, x := range anyList(g["extraDocs"]) {
		if m, ok := x.(map[string]any); ok {
			files = append(files, anyList(m["files"])...)
		}
	}
	remarks := "Received through gate entry " + gno
	if n := strings.TrimSpace(q.Note); n != "" {
		remarks += " · " + clip(n, 300)
	}
	docNo := str(g, "docNo")
	isInv := strings.Contains(strings.ToLower(str(g, "docType")), "invoice")
	ref, mode := "", ""
	hq := gate == "HQ"
	switch {
	case str(g, "cashId") != "":
		mode, ref = "cash", firstNonEmpty(str(docData("cashbuys", str(g, "cashId")), "no"), "cash purchase")
	case hq && str(g, "poId") != "" && docData("pos", str(g, "poId")) != nil:
		po := docData("pos", str(g, "poId"))
		pl := map[string]map[string]any{}
		for _, l := range subList(po, "lines") {
			pl[str(l, "key")] = l
		}
		recv, _ := po["received"].(map[string]any)
		nr := map[string]any{}
		for k, v := range recv {
			nr[k] = v
		}
		var gl []any
		for i, l := range lines {
			p := pl[str(l, "poKey")]
			qn := fnum(l["qty"])
			if p == nil || qn <= 0 {
				continue
			}
			ik := firstNonEmpty(str(p, "itemKey"), itemKeyOf(p))
			_ = i
			gl = append(gl, map[string]any{"key": str(p, "key"), "desc": str(p, "desc"), "spec": str(p, "spec"), "unit": str(p, "unit"), "cat": str(p, "cat"), "itemKey": ik, "sup": qn, "recv": qn, "rej": 0.0, "acc": qn})
			nr[str(p, "key")] = math.Round((fnum(nr[str(p, "key")])+qn)*1000) / 1000
		}
		if len(gl) == 0 {
			fail(w, 400, "None of the items on this entry match the purchase order.")
			return
		}
		ref, mode = nextNo("GRN"), "grn"
		grn := map[string]any{"no": ref, "poId": str(g, "poId"), "poNo": str(po, "no"), "vendorName": firstNonEmpty(str(po, "vendorName"), str(g, "party")), "date": date,
			"vehicle": str(g, "vehicle"), "remarks": remarks, "photos": files, "billDocs": []any{}, "signedDocs": []any{}, "lines": gl, "gateId": q.ID, "gateNo": gno, "at": now, "by": u.ID}
		if isInv {
			grn["invoice"], grn["invoiceDate"], grn["challan"] = docNo, str(g, "docDate"), ""
		} else {
			grn["challan"], grn["invoice"] = docNo, ""
		}
		putDocLocked("grns", "gi"+randHex(6), grn)
		po2 := map[string]any{}
		for k, v := range po {
			po2[k] = v
		}
		po2["received"] = nr
		putDocLocked("pos", str(g, "poId"), po2)
	case hq:
		var gl []any
		for i, l := range lines {
			k, c := keyOf(i, l)
			qn := fnum(l["qty"])
			gl = append(gl, map[string]any{"key": fmt.Sprintf("G%d", i+1), "desc": str(l, "desc"), "spec": str(l, "spec"), "unit": firstNonEmpty(str(l, "unit"), "Nos"), "cat": c, "itemKey": k, "recv": qn, "rej": 0.0, "acc": qn})
		}
		ref, mode = nextNo("GRN"), "grn"
		grn := map[string]any{"no": ref, "poId": nil, "type": "gate", "date": date, "party": str(g, "party"), "vehicle": str(g, "vehicle"), "remarks": remarks, "photos": files,
			"lines": gl, "gateId": q.ID, "gateNo": gno, "at": now, "by": u.ID}
		if isInv {
			grn["invoice"], grn["invoiceDate"] = docNo, str(g, "docDate")
		} else {
			grn["challan"] = docNo
		}
		putDocLocked("grns", "gi"+randHex(6), grn)
	case str(g, "ddId") != "" && docData("dispatches", str(g, "ddId")) != nil:
		x := docData("dispatches", str(g, "ddId"))
		if s := str(x, "status"); s != "ordered" && s != "in_transit" {
			if !legacy {
				fail(w, 400, "That vendor delivery is already received or cancelled.")
				return
			}
			ref, mode = firstNonEmpty(str(x, "no"), gno), "direct"
			break
		}
		got := map[string]float64{}
		for _, l := range lines {
			got[str(l, "poKey")] += fnum(l["qty"])
		}
		x2 := map[string]any{}
		for k, v := range x {
			x2[k] = v
		}
		short := false
		var nl []any
		for _, l := range subList(x, "lines") {
			l2 := map[string]any{}
			for k, v := range l {
				l2[k] = v
			}
			rq := got[str(l, "poKey")]
			got[str(l, "poKey")] = 0
			l2["recvQty"] = rq
			if rq+1e-9 < fnum(l["qty"]) {
				short = true
			}
			nl = append(nl, l2)
		}
		x2["lines"] = nl
		x2["status"] = map[bool]string{true: "short", false: "delivered"}[short]
		x2["receivedAt"], x2["receivedOn"], x2["receivedBy"], x2["receivedByName"] = now, date, u.ID, u.Name
		if str(x2, "storeId") == "" {
			x2["storeId"] = "main"
		}
		x2["gateNo"] = gno
		putDocLocked("dispatches", str(g, "ddId"), x2)
		ref, mode = firstNonEmpty(str(x, "no"), gno), "direct"
	default:
		ref, mode = gno, "site"
		for i, l := range lines {
			k, c := keyOf(i, l)
			putDocLocked("sitelog", "gi"+randHex(6), map[string]any{"type": "opening", "projectId": gate, "storeId": "main", "itemKey": k, "desc": str(l, "desc"), "spec": str(l, "spec"),
				"unit": firstNonEmpty(str(l, "unit"), "Nos"), "cat": c, "qty": fnum(l["qty"]), "date": date, "reason": "Received through the gate", "remarks": remarks, "batch": gno, "gateNo": gno,
				"gateId": q.ID, "at": now, "createdBy": u.ID, "createdByName": u.Name})
		}
	}
	g2 := map[string]any{}
	for k, v := range g {
		g2[k] = v
	}
	if legacy { // keep when it was marked; record when it went into stock
		g2["oldStoreRef"] = str(g, "storeRef")
		g2["stockAt"], g2["stockBy"], g2["stockByName"] = now, u.ID, u.Name
	} else {
		g2["storeAt"], g2["storeBy"], g2["storeByName"] = now, u.ID, u.Name
	}
	g2["storeRef"], g2["recvInto"] = ref, mode
	if n := strings.TrimSpace(q.Note); n != "" {
		g2["storeNote"] = clip(n, 300)
	}
	putDocLocked("gate", q.ID, g2)
	st.Audit = append(st.Audit, AuditEntry{At: now, User: u.Username, Name: u.Name, Col: "gate", ID: gno, Op: "update", Ref: gno, Keys: "received into store · " + ref})
	if err := saveLocked(); err != nil {
		fail(w, 500, "The server could not save to disk: "+err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "ref": ref, "mode": mode})
}

// hqIssueCheck: material issued from the HQ store for use (consumed): by the store; cancelled, not deleted.
func hqIssueCheck(u *User, op string, ex, patch, merged map[string]any) error {
	if op == "delete" {
		if isAdmin(u) {
			return nil
		}
		return errors.New("An issue is not deleted; cancel it instead.")
	}
	if err := need(u, "store"); err != nil {
		return err
	}
	if ex != nil {
		for k := range patch {
			if isAdmin(u) && (k == "auth" || k == "status" || k == "authRemark") {
				continue
			}
			if k == "auth" || (k == "status" && str(patch, "status") == "rejected") {
				return errors.New("Only the administrator authenticates material issued for use.")
			}
			if k != "status" && k != "cancelNote" && k != "cancelBy" && k != "cancelAt" {
				return errors.New("An issue cannot be changed. Cancel it and make a new one.")
			}
		}
		return nil
	}
	if !dateRe.MatchString(str(merged, "date")) {
		return errors.New("Enter the date.")
	}
	if strings.TrimSpace(str(merged, "issuedTo")) == "" {
		return errors.New("Enter to whom / for what the material is issued.")
	}
	ls := subList(merged, "lines")
	if len(ls) == 0 || len(ls) > 200 {
		return errors.New("Add the items issued.")
	}
	for _, l := range ls {
		if q, ok := l["qty"].(float64); !ok || q <= 0 || q > 1e9 {
			return errors.New("Enter the quantity of " + str(l, "desc") + ".")
		}
	}
	return nil
}

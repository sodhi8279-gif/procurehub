package main

// Correcting item names and units.
//
// An administrator may correct the spelling, specification, unit or category
// of an item.
// The correction is applied to every record that carries the item (demands,
// quotations, purchase orders, receipts, challans, site stock, job work and
// consumption), so stock and history stay together. Correcting an item onto
// the name of another existing item merges the two. Units are relabelled, not
// converted.

import (
	"encoding/json"
	"io"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// same as itemKey() in the web app
func keyOf(desc, spec, unit string) string {
	return normS(desc) + "|" + normS(spec) + "|" + strings.ToLower(unit)
}

type itemName struct{ Desc, Spec, Unit, Cat string }

var catIDRe = regexp.MustCompile(`^[a-z0-9_-]{1,60}$`)

var renameLineCols = []string{"indents", "rfqs", "pos", "grns", "dispatches", "jobwork", "consumption", "mailquotes", "vreturns", "siteissues", "cashbuys"}
var renameDocCols = []string{"sitelog", "stocklvl", "stockvals"}

// Converting the unit (9.29.0): with a factor (new units per old unit, e.g. 1 Nos = 6 Mtr)
// quantities are multiplied and rates divided in every matched line or entry, including the
// per-site quantities inside a line and the vendors' quoted rates in RFQs.
var convQtyKeys = map[string]bool{"qty": true, "recv": true, "bal": true, "balance": true, "rejected": true, "recvQty": true, "origQty": true, "ordQty": true,
	"approvedQty": true, "supQty": true, "short": true, "maxQty": true, "minQty": true, "min": true, "max": true, "damaged": true, "received": true, "accepted": true,
	"qtyDiff": true, "pqty": true, "orderedQty": true, "rfqQty": true, "dispatched": true, "sent": true,
	"acc": true, "rec": true, "rej": true, "sup": true, "ret": true, "usedNow": true, "tq": true}
var convRateKeys = map[string]bool{"rate": true, "listRate": true, "lastRate": true, "origRate": true, "lowRate": true}

func convScale(m map[string]any, f float64, depth int) map[string]any {
	c := shallowCopy(m)
	for k, v := range c {
		switch x := v.(type) {
		case float64:
			if convQtyKeys[k] {
				c[k] = math.Round(x*f*10000) / 10000
			} else if convRateKeys[k] {
				c[k] = math.Round(x/f*10000) / 10000
			}
		case []any:
			if depth < 2 {
				nl := make([]any, len(x))
				for i, e := range x {
					if em, ok := e.(map[string]any); ok {
						nl[i] = convScale(em, f, depth+1)
					} else {
						nl[i] = e
					}
				}
				c[k] = nl
			}
		}
	}
	return c
}

// quoted rates in an RFQ for the converted lines: quotes[vendor].rates[key] (and list)
func convQuotes(d map[string]any, keys map[string]bool, f float64) {
	qs, ok := d["quotes"].(map[string]any)
	if !ok {
		return
	}
	nq := map[string]any{}
	for v, qv := range qs {
		q, ok := qv.(map[string]any)
		if !ok {
			nq[v] = qv
			continue
		}
		q = shallowCopy(q)
		for _, mk := range []string{"rates", "list"} {
			if rm, ok := q[mk].(map[string]any); ok {
				n := map[string]any{}
				for k, rv := range rm {
					if r, ok := rv.(float64); ok && keys[k] {
						n[k] = math.Round(r/f*10000) / 10000
					} else {
						n[k] = rv
					}
				}
				q[mk] = n
			}
		}
		nq[v] = q
	}
	d["quotes"] = nq
}

func hItemRename(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		From, To itemName
		Dry      bool
		Factor   float64
		Project  string // 9.46.8: only this site's records (its stock, receipts, issues, consumption, demands)
	}
	if !readJSON(w, r, &req, 1<<14) {
		return
	}
	req.To.Desc, req.To.Spec, req.To.Unit = strings.TrimSpace(req.To.Desc), strings.TrimSpace(req.To.Spec), strings.TrimSpace(req.To.Unit)
	if req.To.Desc == "" || req.To.Unit == "" {
		fail(w, 400, "Enter the item name and unit.")
		return
	}
	if req.To.Cat != "" && !catIDRe.MatchString(req.To.Cat) {
		fail(w, 400, "Unknown category.")
		return
	}
	if len(req.To.Desc) > 200 || len(req.To.Spec) > 300 || len(req.To.Unit) > 20 {
		fail(w, 400, "The name is too long.")
		return
	}
	if req.Factor != 0 && (req.Factor < 0 || req.Factor > 1e6 || math.IsNaN(req.Factor)) {
		fail(w, 400, "Enter how many new units make one old unit (a number more than 0).")
		return
	}
	conv := req.Factor > 0 && req.Factor != 1
	if conv && !isAdmin(u) {
		fail(w, 403, "Only an administrator can convert the unit of an item.")
		return
	}
	from := keyOf(req.From.Desc, req.From.Spec, req.From.Unit)
	to := keyOf(req.To.Desc, req.To.Spec, req.To.Unit)
	match := func(m map[string]any) bool {
		if m == nil {
			return false
		}
		if k := str(m, "itemKey"); k != "" && k == from {
			return true
		}
		return str(m, "desc") != "" && keyOf(str(m, "desc"), str(m, "spec"), str(m, "unit")) == from
	}
	fix := func(m map[string]any) map[string]any {
		c := shallowCopy(m)
		if conv {
			c = convScale(m, req.Factor, 0)
		}
		c["desc"], c["spec"], c["unit"] = req.To.Desc, req.To.Spec, req.To.Unit
		if req.To.Cat != "" { // demand lines keep it as "category", the others as "cat"
			if _, has := c["category"]; has {
				c["category"] = req.To.Cat
				c["catSrc"] = "manual"
			}
			if _, has := c["cat"]; has || c["category"] == nil {
				c["cat"] = req.To.Cat
			}
		}
		if _, has := c["itemKey"]; has {
			c["itemKey"] = to
		}
		return c
	}
	mu.Lock()
	defer mu.Unlock()
	// a site's records: those of the site, and transfers going out of it (else its stock would split)
	inSite := func(m map[string]any) bool {
		return req.Project == "" || str(m, "projectId") == req.Project || str(m, "fromProjectId") == req.Project
	}
	if req.Project != "" {
		if st.Cols["projects"][req.Project] == nil {
			fail(w, 400, "Unknown site.")
			return
		}
		if !inScope(u, req.Project) {
			fail(w, 403, "That site is not yours.")
			return
		}
	}
	type change struct {
		col, id string
		data    map[string]any
	}
	var changes []change
	lines := 0
	for _, col := range renameLineCols {
		for id, d := range st.Cols[col] {
			if d == nil || d.Deleted || d.Data == nil || !inSite(d.Data) {
				continue
			}
			ls := anyList(d.Data["lines"])
			var nl []any
			hit := 0
			hitKeys := map[string]bool{}
			for i, li := range ls {
				m, ok := li.(map[string]any)
				if ok && match(m) {
					if nl == nil {
						nl = append([]any(nil), ls...)
					}
					nl[i] = fix(m)
					hit++
					if k := str(m, "key"); k != "" {
						hitKeys[k] = true
					}
				}
			}
			if hit > 0 {
				nd := shallowCopy(d.Data)
				nd["lines"] = nl
				if conv && col == "rfqs" {
					convQuotes(nd, hitKeys, req.Factor)
				}
				changes = append(changes, change{col, id, nd})
				lines += hit
			}
		}
	}
	for _, col := range renameDocCols {
		for id, d := range st.Cols[col] {
			if d == nil || d.Deleted || !match(d.Data) || !inSite(d.Data) {
				continue
			}
			nd := fix(d.Data)
			if col == "stocklvl" {
				nd["itemKey"] = to
			}
			changes = append(changes, change{col, id, nd})
			lines++
		}
	}
	if req.Dry {
		writeJSON(w, 200, map[string]any{"ok": true, "docs": len(changes), "lines": lines, "merge": from != to && keyInUse(to)})
		return
	}
	if !conv && from == to && req.From.Desc == req.To.Desc && req.From.Spec == req.To.Spec && req.From.Unit == req.To.Unit && req.To.Cat == "" {
		writeJSON(w, 200, map[string]any{"ok": true, "docs": 0, "lines": 0})
		return
	}
	for _, c := range changes {
		st.Rev++
		st.Cols[c.col][c.id] = &Doc{Rev: st.Rev, Data: c.data}
	}
	st.Audit = append(st.Audit, AuditEntry{At: time.Now().UnixMilli(), User: u.Username, Name: u.Name, Col: "items", ID: "", Op: "update", Ref: clip(req.From.Desc+" "+req.From.Spec+" ("+req.From.Unit+")", 120),
		Keys: clip(map[bool]string{true: "at " + str(docData("projects", req.Project), "name") + " only: "}[req.Project != ""]+"corrected to "+req.To.Desc+" "+req.To.Spec+" ("+req.To.Unit+")"+map[bool]string{true: " · category " + req.To.Cat}[req.To.Cat != ""]+map[bool]string{true: " · converted 1 " + req.From.Unit + " = " + strconv.FormatFloat(req.Factor, 'f', -1, 64) + " " + req.To.Unit}[conv], 200)})
	if err := saveLocked(); err != nil {
		fail(w, 500, "The server could not save to disk: "+err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "docs": len(changes), "lines": lines})
}

// keyInUse: is there already stock or history under this item? (caller holds mu)
func keyInUse(k string) bool {
	for _, col := range append(append([]string{}, renameLineCols...), renameDocCols...) {
		for _, d := range st.Cols[col] {
			if d == nil || d.Deleted || d.Data == nil {
				continue
			}
			if str(d.Data, "itemKey") == k || (str(d.Data, "desc") != "" && keyOf(str(d.Data, "desc"), str(d.Data, "spec"), str(d.Data, "unit")) == k) {
				return true
			}
			for _, li := range anyList(d.Data["lines"]) {
				if m, ok := li.(map[string]any); ok && (str(m, "itemKey") == k || (str(m, "desc") != "" && keyOf(str(m, "desc"), str(m, "spec"), str(m, "unit")) == k)) {
					return true
				}
			}
		}
	}
	return false
}

// Deleting an item everywhere (administrators only).
//
// The item's lines are taken out of every demand, RFQ, purchase order,
// receipt, challan, gate pass, job work, consumption report and return, and
// its site stock entries are removed. A record left with no lines at all is
// deleted. A full copy of the data is saved first in the backups folder
// (before-item-delete-….json), from which Settings → Backup → Restore brings
// everything back.
func hItemDelete(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Items []itemName
		Dry   bool
	}
	if !readJSON(w, r, &req, 1<<16) {
		return
	}
	if len(req.Items) == 0 || len(req.Items) > 200 {
		fail(w, 400, "Choose the item to delete.")
		return
	}
	keys := map[string]bool{}
	for _, it := range req.Items {
		keys[keyOf(it.Desc, it.Spec, it.Unit)] = true
	}
	match := func(m map[string]any) bool {
		if m == nil {
			return false
		}
		if k := str(m, "itemKey"); k != "" && keys[k] {
			return true
		}
		return str(m, "desc") != "" && keys[keyOf(str(m, "desc"), str(m, "spec"), str(m, "unit"))]
	}
	mu.Lock()
	defer mu.Unlock()
	// 9.32.7: an item still in stock at any site is not deleted — club it into another item instead
	if !req.Dry {
		for pid, m := range siteStockLocked() {
			for k, row := range m {
				if keys[k] && row.bal() > 1e-6 {
					code := pid
					if pd := st.Cols["projects"][pid]; pd != nil && pd.Data != nil {
						code = firstNonEmpty(str(pd.Data, "code"), str(pd.Data, "name"))
					}
					fail(w, 409, "This item is still in stock ("+strconv.FormatFloat(math.Round(row.bal()*1000)/1000, 'f', -1, 64)+" "+row.Unit+" at "+code+"). Club it into another item, or bring the stock to zero, before deleting.")
					return
				}
			}
		}
	}
	type change struct {
		col, id string
		data    map[string]any // nil: delete the record
	}
	var changes []change
	lines, gone := 0, 0
	var goneRefs []string
	for _, col := range renameLineCols {
		for id, d := range st.Cols[col] {
			if d == nil || d.Deleted || d.Data == nil {
				continue
			}
			ls := anyList(d.Data["lines"])
			var keep []any
			hit := 0
			for _, li := range ls {
				if m, ok := li.(map[string]any); ok && match(m) {
					hit++
					continue
				}
				keep = append(keep, li)
			}
			if hit == 0 {
				continue
			}
			lines += hit
			if len(keep) == 0 {
				changes = append(changes, change{col, id, nil})
				gone++
				if n := str(d.Data, "no"); n != "" && len(goneRefs) < 30 {
					goneRefs = append(goneRefs, n)
				}
				continue
			}
			nd := shallowCopy(d.Data)
			nd["lines"] = keep
			changes = append(changes, change{col, id, nd})
		}
	}
	for _, col := range renameDocCols {
		for id, d := range st.Cols[col] {
			if d == nil || d.Deleted || !match(d.Data) {
				continue
			}
			changes = append(changes, change{col, id, nil})
			lines++
		}
	}
	if req.Dry {
		writeJSON(w, 200, map[string]any{"ok": true, "docs": len(changes), "lines": lines, "gone": gone, "goneRefs": goneRefs})
		return
	}
	if len(changes) > 0 {
		if b, err := json.Marshal(exportLocked()); err == nil {
			os.MkdirAll(filepath.Join(dataDir, "backups"), 0700)
			if err := os.WriteFile(filepath.Join(dataDir, "backups", "before-item-delete-"+time.Now().Format("2006-01-02-150405")+".json"), b, 0600); err != nil {
				fail(w, 500, "Could not save the safety copy before deleting: "+err.Error())
				return
			}
		}
	}
	for _, c := range changes {
		st.Rev++
		if c.data == nil {
			st.Cols[c.col][c.id] = &Doc{Rev: st.Rev, Deleted: true}
		} else {
			st.Cols[c.col][c.id] = &Doc{Rev: st.Rev, Data: c.data}
		}
	}
	names := []string{}
	for _, it := range req.Items {
		names = append(names, strings.TrimSpace(it.Desc+" "+it.Spec)+" ("+it.Unit+")")
	}
	st.Audit = append(st.Audit, AuditEntry{At: time.Now().UnixMilli(), User: u.Username, Name: u.Name, Col: "items", ID: "", Op: "delete", Ref: clip(strings.Join(names, ", "), 120),
		Keys: clip("deleted everywhere: "+strconv.Itoa(lines)+" lines in "+strconv.Itoa(len(changes))+" records", 200)})
	if err := saveLocked(); err != nil {
		fail(w, 500, "The server could not save to disk: "+err.Error())
		return
	}
	notifyLocked()
	writeJSON(w, 200, map[string]any{"ok": true, "docs": len(changes), "lines": lines, "gone": gone})
}

// hXLSXRead returns the cells of an uploaded Excel file (the item template).
func hXLSXRead(w http.ResponseWriter, r *http.Request, u *User) {
	if r.Method != http.MethodPost {
		fail(w, 405, "Use POST.")
		return
	}
	b, err := io.ReadAll(io.LimitReader(r.Body, 20<<20))
	if err != nil || len(b) == 0 {
		fail(w, 400, "The file could not be received.")
		return
	}
	sheets, err := readXLSX(b)
	if err != nil {
		fail(w, 400, "That file could not be read as an Excel (.xlsx) file. Save it as Excel Workbook (.xlsx) and try again.")
		return
	}
	writeJSON(w, 200, map[string]any{"sheets": sheets})
}

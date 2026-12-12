package main

// Cash (counter) purchases.
//
// Small items bought for cash at a site, or at HQ for a project, are entered
// by people given the right to spend (HQ right "cash_spend", or a site login
// marked "May make cash purchases"), within their limit per bill. Each entry is
// approved by the approver (right "cash_approve") and then finally by the
// person who grants purchase orders (right "po_approve"). Material consumed
// from it — at once, or later — goes through the same two approvals. Stock
// counts the purchase and its consumption once they are finally approved.

import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"
)

var cashEditable = map[string]bool{"date": true, "shop": true, "shopGstin": true, "vendorId": true, "billNo": true, "billDate": true, "payMode": true, "payRef": true, "purpose": true, "lines": true, "photos": true, "useRemarks": true, "at": true, "charges": true, "roundAuto": true, "roundOff": true, "scanned": true, "billType": true, "payTerm": true, "dueDate": true, "paidFrom": true, "imprestOf": true, "explain": true}

func cashMaySpend(u *User, d map[string]any) bool {
	if u.Role == "site" {
		return u.CashSpend && str(d, "location") == "site" && str(d, "projectId") == u.ProjectID
	}
	return can(u, "cash_spend") && (str(d, "projectId") == "" || inScope(u, str(d, "projectId")))
}

// cashCharges cleans the extra charges of a bill: freight, loading… before tax
// (GST charged on them at their own GST %) and other expenses after tax (added
// as they are), plus the round off. It returns before-tax amount, its GST,
// after-tax amount and the round off amount still to be worked out (auto).
func cashCharges(nd map[string]any, strict bool) (before, cgst, after float64, err error) {
	out := []any{}
	for _, ci := range anyList(nd["charges"]) {
		c, _ := ci.(map[string]any)
		amt := fnum(c["amt"])
		if c == nil || amt == 0 {
			continue
		}
		label := clip(strings.TrimSpace(str(c, "label")), 80)
		if label == "" {
			if strict {
				return 0, 0, 0, errors.New("Write what each extra charge is for (e.g. Freight, Loading & unloading).")
			}
			label = "Other charges"
		}
		if amt < 0 || amt > 1e8 {
			return 0, 0, 0, errors.New("Check the amount of " + label + ".")
		}
		when, g := "before", fnum(c["gst"])
		if str(nd, "billType") == "nongst" {
			g = 0
		}
		if str(c, "when") == "after" {
			when, g = "after", 0
		}
		if g < 0 || g > 100 {
			return 0, 0, 0, errors.New("GST % for " + label + " must be between 0 and 100.")
		}
		amt = float64(int64(amt*100+0.5)) / 100
		if when == "before" {
			before += amt
			cgst += amt * g / 100
		} else {
			after += amt
		}
		out = append(out, map[string]any{"label": label, "amt": amt, "when": when, "gst": g})
	}
	nd["charges"] = out
	ro := fnum(nd["roundOff"])
	if ro > 1000 || ro < -1000 {
		return 0, 0, 0, errors.New("Round off can be at most ₹1,000.")
	}
	nd["roundOff"] = float64(int64(ro*100+sign(ro)*0.5)) / 100
	nd["roundAuto"] = nd["roundAuto"] == true
	return before, cgst, after, nil
}

func sign(x float64) float64 {
	if x < 0 {
		return -1
	}
	return 1
}

// cashCheckLines validates the lines and returns the bill total incl. GST,
// freight and other charges. A draft (strict false) may still be incomplete.
func cashCheckLines(nd map[string]any, strict ...bool) (float64, error) {
	full := len(strict) == 0 || strict[0]
	ls := anyList(nd["lines"])
	if len(ls) == 0 && full {
		return 0, errors.New("Add at least one item.")
	}
	total := 0.0
	for _, li := range ls {
		m, ok := li.(map[string]any)
		if !ok {
			continue
		}
		if strings.TrimSpace(str(m, "desc")) == "" && full {
			return 0, errors.New("Enter the item on every line.")
		}
		if str(nd, "billType") == "nongst" { // a bill without GST: no GST on any line
			m["gst"] = 0.0
		}
		q, _ := m["qty"].(float64)
		r, _ := m["rate"].(float64)
		g, _ := m["gst"].(float64)
		un, _ := m["usedNow"].(float64)
		if full && (!(q > 0) || r < 0 || g < 0 || un < 0 || un > q+1e-9) {
			return 0, errors.New("Check the quantity, rate and GST of " + str(m, "desc") + ".")
		}
		amt := q * r * (1 + g/100)
		m["amount"] = float64(int64(amt*100+0.5)) / 100
		total += amt
	}
	before, cgst, after, err := cashCharges(nd, full)
	if err != nil {
		return 0, err
	}
	total += before + cgst + after
	ro := fnum(nd["roundOff"])
	if nd["roundAuto"] == true {
		ro = math.Round(total) - total
		ro = float64(int64(ro*100+sign(ro)*0.5)) / 100
	}
	total += ro
	total = float64(int64(total*100+0.5)) / 100
	nd["total"] = total
	return total, nil
}

func cashLog(ex, nd map[string]any, e map[string]any) {
	nd["log"] = append(append([]any{}, anyList(ex["log"])...), e)
}

func cashGuard(u *User, ex, patch, nd map[string]any) error {
	now := time.Now().UnixMilli()
	if ex == nil { // new entry
		if !cashMaySpend(u, nd) {
			return errors.New("You have not been given the right to make cash purchases. Ask your administrator.")
		}
		if l := str(nd, "location"); l != "site" && l != "hq" {
			return errors.New("Choose where the material was bought for.")
		}
		if str(nd, "location") == "site" && str(nd, "projectId") == "" {
			return errors.New("Choose the site.")
		}
		if nd["draft"] == true { // saved to finish later; nobody else sees it yet
			delete(nd, "draft")
			if _, err := cashCheckLines(nd, false); err != nil {
				return err
			}
			for _, k := range []string{"appr", "fin", "uses", "log", "returnNote"} {
				delete(nd, k)
			}
			if err := cashCheckSrcs(nd); err != nil {
				return err
			}
			nd["status"], nd["by"], nd["byName"] = "draft", u.ID, u.Name
			nd["log"] = []any{map[string]any{"type": "draft", "by": u.Name, "at": now}}
			return nil
		}
		if strings.TrimSpace(str(nd, "shop")) == "" || strings.TrimSpace(str(nd, "purpose")) == "" {
			return errors.New("Enter the shop and the purpose of the purchase.")
		}
		total, err := cashCheckLines(nd)
		if err != nil {
			return err
		}
		if u.CashLimit > 0 && total > u.CashLimit+0.005 {
			return fmt.Errorf("This bill (₹%.2f) is above your cash purchase limit of ₹%.2f per bill. Ask HQ.", total, u.CashLimit)
		}
		for _, k := range []string{"appr", "fin", "uses", "log", "returnNote"} {
			delete(nd, k)
		}
		if err := cashCheckSrcs(nd); err != nil {
			return err
		}
		nd["status"], nd["by"], nd["byName"], nd["enteredAt"] = "pending", u.ID, u.Name, now
		nd["log"] = []any{map[string]any{"type": "entered", "by": u.Name, "at": now}}
		return nil
	}
	status := str(ex, "status")
	// approval steps on the purchase or on one of its consumption entries
	if st, ok := patch["step"].(map[string]any); ok {
		for k := range patch {
			if k != "step" {
				return errors.New("Approve or return on its own.")
			}
		}
		delete(nd, "step")
		action, remark, useID := str(st, "action"), clip(str(st, "remark"), 500), str(st, "useId")
		target, uses := ex, anyList(ex["uses"])
		idx := -1
		if useID != "" {
			for i, x := range uses {
				if m, _ := x.(map[string]any); str(m, "id") == useID {
					idx, target = i, m
				}
			}
			if idx < 0 {
				return errors.New("This consumption entry no longer exists.")
			}
		}
		cur := str(target, "status")
		res := shallowCopy(target)
		appr, _ := target["appr"].(map[string]any)
		switch action {
		case "approve":
			if cur != "pending" {
				return errors.New("This is not waiting for the approver.")
			}
			if !can(u, "cash_approve") {
				return errors.New("Only the approver of cash purchases can approve this.")
			}
			if str(target, "by") == u.ID {
				return errors.New("You entered this, so another person must approve it.")
			}
			// 9.64.0: the goods are already in use; the approver's review closes the purchase — no second approval
			rv := map[string]any{"by": u.ID, "byName": u.Name, "designation": firstNonEmpty(u.Designation, "Approver"), "sign": u.Sign, "at": now, "remark": remark}
			res["status"], res["appr"], res["fin"] = "final", rv, rv
		case "final": // purchases approved before 9.64.0 and still waiting for the second approval
			if cur != "approved" {
				return errors.New("This is not waiting for final approval.")
			}
			if !can(u, "po_approve") && !can(u, "cash_approve") {
				return errors.New("Only the approver of cash purchases can close this.")
			}
			if str(target, "by") == u.ID {
				return errors.New("You entered this, so another person must approve it.")
			}
			_ = appr
			res["status"], res["fin"] = "final", map[string]any{"by": u.ID, "byName": u.Name, "designation": firstNonEmpty(u.Designation, "Director (Procurement)"), "sign": u.Sign, "at": now, "remark": remark}
		case "return", "reject":
			if cur != "pending" && cur != "approved" {
				return errors.New("This can no longer be returned or rejected.")
			}
			if !can(u, "cash_approve") && !(cur == "approved" && can(u, "po_approve")) {
				return errors.New("Only the approver can do this.")
			}
			if remark == "" {
				return errors.New("Write the reason.")
			}
			res["status"] = map[string]string{"return": "returned", "reject": "rejected"}[action]
			res["returnNote"] = map[string]any{"by": u.ID, "byName": u.Name, "at": now, "remark": remark}
			if useID != "" && action == "return" {
				res["status"] = "rejected" // a consumption entry is simply made again
			}
		default:
			return errors.New("Unknown step.")
		}
		what := "purchase"
		if useID != "" {
			nu := append([]any{}, uses...)
			nu[idx] = res
			nd["uses"] = nu
			what = "consumption " + str(target, "no")
		} else {
			for k, v := range res {
				nd[k] = v
			}
			if action == "approve" || action == "final" || action == "return" {
				delete(nd, "returnNote")
				if action == "return" || action == "reject" {
					nd["returnNote"] = res["returnNote"]
				}
			}
		}
		cashLog(ex, nd, map[string]any{"type": action, "what": what, "by": u.Name, "at": now, "remark": remark})
		return nil
	}
	// material consumed from it
	if add, ok := patch["addUse"].(map[string]any); ok {
		for k := range patch {
			if k != "addUse" {
				return errors.New("Record the consumption on its own.")
			}
		}
		delete(nd, "addUse")
		if status == "rejected" {
			return errors.New("This cash purchase was rejected.")
		}
		if !(u.Role == "site" && u.ProjectID == str(ex, "projectId")) && !cashMaySpend(u, ex) && str(ex, "by") != u.ID {
			return errors.New("You cannot record consumption for this purchase.")
		}
		remarks := clip(str(add, "remarks"), 1000)
		if remarks == "" {
			return errors.New("Write the remarks about the consumption.")
		}
		qtys, _ := add["qty"].(map[string]any)
		ls := anyList(ex["lines"])
		used := map[int]float64{}
		for i, li := range ls {
			m, _ := li.(map[string]any)
			v, _ := m["usedNow"].(float64)
			used[i] = v
		}
		for _, x := range anyList(ex["uses"]) {
			m, _ := x.(map[string]any)
			if str(m, "status") == "rejected" {
				continue
			}
			q, _ := m["qty"].(map[string]any)
			for k, v := range q {
				var i int
				fmt.Sscan(k, &i)
				f, _ := v.(float64)
				used[i] += f
			}
		}
		clean := map[string]any{}
		for k, v := range qtys {
			var i int
			if _, err := fmt.Sscan(k, &i); err != nil || i < 0 || i >= len(ls) {
				return errors.New("Invalid item.")
			}
			f, _ := v.(float64)
			if f <= 0 {
				continue
			}
			m, _ := ls[i].(map[string]any)
			bought, _ := m["qty"].(float64)
			if used[i]+f > bought+1e-9 {
				return fmt.Errorf("Only %v %s of %s is left from this purchase.", bought-used[i], str(m, "unit"), str(m, "desc"))
			}
			clean[k] = f
		}
		if len(clean) == 0 {
			return errors.New("Enter the quantity consumed.")
		}
		n := len(anyList(ex["uses"])) + 1
		e := map[string]any{"id": "u" + randHex(5), "no": fmt.Sprintf("%s-C%d", str(ex, "no"), n), "date": firstNonEmpty(str(add, "date"), time.Now().Format("2006-01-02")),
			"qty": clean, "remarks": remarks, "status": "pending", "by": u.ID, "byName": u.Name, "at": now}
		nd["uses"] = append(append([]any{}, anyList(ex["uses"])...), e)
		cashLog(ex, nd, map[string]any{"type": "consumption", "what": str(e, "no"), "by": u.Name, "at": now, "remark": remarks})
		return nil
	}
	// correction by the approver / final approver / administrator before approving
	if patch["review"] == true {
		return cashReview(u, ex, patch, nd, now)
	}
	// correction by the person who entered it, while it is still with the approver or was returned
	if str(ex, "by") != u.ID {
		return errors.New("Only the person who entered this cash purchase can change it.")
	}
	if status == "draft" {
		return cashDraftUpdate(u, ex, patch, nd, now)
	}
	if status != "pending" && status != "returned" {
		return errors.New("This cash purchase is already approved and can no longer be changed.")
	}
	for k := range patch {
		if !cashEditable[k] && k != "resubmit" {
			return errors.New("This part of the cash purchase cannot be changed.")
		}
	}
	for _, k := range []string{"no", "location", "projectId", "by", "byName", "enteredAt", "appr", "fin", "uses", "log", "status", "returnNote"} {
		if v, has := ex[k]; has {
			nd[k] = v
		} else {
			delete(nd, k)
		}
	}
	delete(nd, "resubmit")
	total, err := cashCheckLines(nd)
	if err != nil {
		return err
	}
	if u.CashLimit > 0 && total > u.CashLimit+0.005 {
		return fmt.Errorf("This bill (₹%.2f) is above your cash purchase limit of ₹%.2f per bill.", total, u.CashLimit)
	}
	if status == "returned" && patch["resubmit"] == true {
		nd["status"] = "pending"
		delete(nd, "returnNote")
		cashLog(ex, nd, map[string]any{"type": "resubmitted", "by": u.Name, "at": now, "remark": clip(str(nd, "explain"), 1000)})
	}
	return nil
}

// cashInStock (9.42.0): the material of a cash purchase has already arrived, so it
// counts in stock — and what the person entering it marked "used at once" counts as
// consumed — as soon as it is sent (not a draft). The two approvals only book the
// expenditure. A purchase rejected outright drops out again.
func cashInStock(d map[string]any) bool {
	switch str(d, "status") {
	case "pending", "approved", "final", "returned":
		return true
	}
	return false
}

// cashUsedFinal: quantity consumed per line — used at once, plus later consumption
// entered from it (not rejected).
func cashUsedFinal(d map[string]any) map[int]float64 {
	u := map[int]float64{}
	if !cashInStock(d) {
		return u
	}
	for i, l := range subList(d, "lines") {
		u[i] = fnum(l["usedNow"])
	}
	for _, x := range subList(d, "uses") {
		if s := str(x, "status"); s == "rejected" || s == "draft" {
			continue
		}
		q, _ := x["qty"].(map[string]any)
		for k, v := range q {
			var i int
			if _, err := fmt.Sscan(k, &i); err == nil {
				u[i] += fnum(v)
			}
		}
	}
	return u
}

// cashCheckSrcs: a cash purchase entered from a demand names the demand items
// it buys; they must be items approved for cash purchase on that site's demand
// and not already bought in another cash purchase.
func cashCheckSrcs(nd map[string]any) error {
	srcs := anyList(nd["srcs"])
	if len(srcs) == 0 {
		delete(nd, "srcs")
		delete(nd, "indentId")
		delete(nd, "indentNo")
		return nil
	}
	if len(srcs) > 100 {
		return errors.New("Too many demand items.")
	}
	taken := map[string]bool{}
	for _, d := range st.Cols["cashbuys"] {
		if d == nil || d.Deleted || str(d.Data, "status") == "rejected" {
			continue
		}
		for _, s := range subList(d.Data, "srcs") {
			taken[str(s, "indentId")+"|"+str(s, "lineId")] = true
		}
	}
	var out []any
	for _, x := range srcs {
		s, _ := x.(map[string]any)
		iid, lid := str(s, "indentId"), str(s, "lineId")
		ind := docData("indents", iid)
		if ind == nil || ind["cancelled"] == true {
			return errors.New("The demand was not found or is cancelled.")
		}
		if str(nd, "location") != "site" || str(ind, "projectId") != str(nd, "projectId") {
			return errors.New("A cash purchase against a demand must be for that demand's site.")
		}
		var dl map[string]any
		for _, l := range subList(ind, "lines") {
			if str(l, "id") == lid {
				dl = l
			}
		}
		if dl == nil || str(dl, "buyVia") != "cash" || str(dl, "poId") != "" {
			return errors.New("An item of the demand is no longer approved for cash purchase; refresh the page.")
		}
		if taken[iid+"|"+lid] {
			return errors.New(str(dl, "desc") + " was already bought in another cash purchase.")
		}
		taken[iid+"|"+lid] = true
		q, _ := s["qty"].(float64)
		out = append(out, map[string]any{"indentId": iid, "lineId": lid, "qty": q, "desc": str(dl, "desc")})
	}
	nd["srcs"] = out
	nd["indentId"] = str(srcs[0].(map[string]any), "indentId")
	return nil
}

// cashDraftUpdate: the person who saved a draft changes it, keeps it as a draft,
// or sends it for approval (submit) — then everything is checked as for a new entry.
func cashDraftUpdate(u *User, ex, patch, nd map[string]any, now int64) error {
	for k := range patch {
		if !cashEditable[k] && k != "submit" {
			return errors.New("This part of the cash purchase cannot be changed.")
		}
	}
	for _, k := range []string{"no", "location", "projectId", "by", "byName", "appr", "fin", "uses", "log", "status", "returnNote", "srcs", "indentId", "indentNo"} {
		if v, has := ex[k]; has {
			nd[k] = v
		} else {
			delete(nd, k)
		}
	}
	delete(nd, "submit")
	if patch["submit"] != true {
		_, err := cashCheckLines(nd, false)
		return err
	}
	if !cashMaySpend(u, nd) {
		return errors.New("You have not been given the right to make cash purchases. Ask your administrator.")
	}
	if strings.TrimSpace(str(nd, "shop")) == "" || strings.TrimSpace(str(nd, "purpose")) == "" {
		return errors.New("Enter the shop and the purpose of the purchase.")
	}
	if len(anyList(nd["photos"])) == 0 {
		return errors.New("Attach the bill or cash memo.")
	}
	total, err := cashCheckLines(nd)
	if err != nil {
		return err
	}
	if u.CashLimit > 0 && total > u.CashLimit+0.005 {
		return fmt.Errorf("This bill (₹%.2f) is above your cash purchase limit of ₹%.2f per bill. Ask HQ.", total, u.CashLimit)
	}
	nd["status"], nd["enteredAt"] = "pending", now
	cashLog(ex, nd, map[string]any{"type": "entered", "by": u.Name, "at": now})
	return nil
}

// cashMayReview: who may correct a cash purchase waiting for them — the approver
// (waiting for approval), the final approver (waiting for final approval), or an
// administrator at either stage. Nobody corrects what they will not be judging.
func cashMayReview(u *User, ex map[string]any) bool {
	st := str(ex, "status")
	if st != "pending" && st != "approved" {
		return false
	}
	if isAdmin(u) {
		return true
	}
	if u.Role == "site" || str(ex, "by") == u.ID {
		return false
	}
	if st == "pending" {
		return can(u, "cash_approve")
	}
	appr, _ := ex["appr"].(map[string]any)
	return can(u, "po_approve") && str(appr, "by") != u.ID
}

func cashReview(u *User, ex, patch, nd map[string]any, now int64) error {
	if !cashMayReview(u, ex) {
		if st := str(ex, "status"); st != "pending" && st != "approved" {
			return errors.New("This cash purchase is no longer waiting for approval, so it cannot be corrected.")
		}
		return errors.New("Only the approver waiting on this entry, the final approver or an administrator can correct it.")
	}
	for k := range patch {
		if !cashEditable[k] && k != "review" && k != "reviewNote" {
			return errors.New("This part of the cash purchase cannot be changed.")
		}
	}
	note := clip(strings.TrimSpace(str(patch, "reviewNote")), 500)
	for _, k := range []string{"no", "location", "projectId", "by", "byName", "enteredAt", "appr", "fin", "uses", "log", "status", "returnNote", "srcs", "indentId", "indentNo", "corrections"} {
		if v, has := ex[k]; has {
			nd[k] = v
		} else {
			delete(nd, k)
		}
	}
	delete(nd, "review")
	delete(nd, "reviewNote")
	if _, err := cashCheckLines(nd); err != nil {
		return err
	}
	changes := cashDiff(ex, nd)
	if len(changes) == 0 {
		return errors.New("Nothing was changed.")
	}
	role := "Approver"
	if str(ex, "status") == "approved" {
		role = "Final approver"
	}
	if isAdmin(u) {
		role = "Administrator"
	}
	e := map[string]any{"by": u.ID, "byName": u.Name, "role": role, "at": now, "note": note, "changes": changes,
		"oldTotal": fnum(ex["total"]), "newTotal": fnum(nd["total"])}
	nd["corrections"] = append(append([]any{}, anyList(ex["corrections"])...), e)
	cashLog(ex, nd, map[string]any{"type": "corrected", "by": u.Name, "at": now, "remark": strings.Join(changes, "; ")})
	return nil
}

func cashFmt(f float64) string {
	s := strconv.FormatFloat(math.Round(f*100)/100, 'f', -1, 64)
	return s
}

// cashDiff lists, in plain words, what a correction changed.
func cashDiff(ex, nd map[string]any) []string {
	out := []string{}
	name := func(m map[string]any) string {
		n := str(m, "desc")
		if sp := str(m, "spec"); sp != "" {
			n += " (" + sp + ")"
		}
		return n
	}
	ol, nl := anyList(ex["lines"]), anyList(nd["lines"])
	for i := 0; i < len(ol) || i < len(nl); i++ {
		var a, b map[string]any
		if i < len(ol) {
			a, _ = ol[i].(map[string]any)
		}
		if i < len(nl) {
			b, _ = nl[i].(map[string]any)
		}
		switch {
		case a == nil && b != nil:
			out = append(out, "added "+name(b)+" "+cashFmt(fnum(b["qty"]))+" "+str(b, "unit")+" @ ₹"+cashFmt(fnum(b["rate"])))
		case a != nil && b == nil:
			out = append(out, "removed "+name(a))
		case a != nil && b != nil:
			parts := []string{}
			if name(a) != name(b) {
				parts = append(parts, "item “"+name(a)+"” → “"+name(b)+"”")
			}
			if str(a, "unit") != str(b, "unit") {
				parts = append(parts, "unit "+str(a, "unit")+" → "+str(b, "unit"))
			}
			for _, f := range []struct{ k, l, pre string }{{"qty", "qty", ""}, {"rate", "rate", "₹"}, {"gst", "GST %", ""}, {"usedNow", "used at once", ""}} {
				if math.Abs(fnum(a[f.k])-fnum(b[f.k])) > 1e-9 {
					parts = append(parts, f.l+" "+f.pre+cashFmt(fnum(a[f.k]))+" → "+f.pre+cashFmt(fnum(b[f.k])))
				}
			}
			if len(parts) > 0 {
				out = append(out, str(b, "desc")+": "+strings.Join(parts, ", "))
			}
		}
	}
	chg := func(m map[string]any) string {
		xs := []string{}
		for _, ci := range anyList(m["charges"]) {
			c, _ := ci.(map[string]any)
			w := "before tax, GST " + cashFmt(fnum(c["gst"])) + "%"
			if str(c, "when") == "after" {
				w = "after tax"
			}
			xs = append(xs, str(c, "label")+" ₹"+cashFmt(fnum(c["amt"]))+" ("+w+")")
		}
		if m["roundAuto"] == true {
			xs = append(xs, "round off to nearest ₹")
		} else if r := fnum(m["roundOff"]); r != 0 {
			xs = append(xs, "round off ₹"+cashFmt(r))
		}
		if len(xs) == 0 {
			return "none"
		}
		return strings.Join(xs, ", ")
	}
	if a, b := chg(ex), chg(nd); a != b {
		out = append(out, "charges: "+a+" → "+b)
	}
	for _, f := range []struct{ k, l string }{{"shop", "shop"}, {"shopGstin", "GSTIN"}, {"billNo", "bill no."}, {"billDate", "bill date"}, {"date", "date"}, {"payMode", "paid by"}, {"purpose", "purpose"}} {
		if strings.TrimSpace(str(ex, f.k)) != strings.TrimSpace(str(nd, f.k)) {
			out = append(out, f.l+" “"+str(ex, f.k)+"” → “"+str(nd, f.k)+"”")
		}
	}
	if len(anyList(ex["photos"])) != len(anyList(nd["photos"])) {
		out = append(out, "bill photos changed")
	}
	if len(out) > 0 && math.Abs(fnum(ex["total"])-fnum(nd["total"])) > 0.004 {
		out = append(out, "total ₹"+cashFmt(fnum(ex["total"]))+" → ₹"+cashFmt(fnum(nd["total"])))
	}
	return out
}

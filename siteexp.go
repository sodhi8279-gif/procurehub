package main

import (
	"errors"
	"math"
	"strings"
	"time"
)

// Site expense register (9.55.0).
//   sitefund — money HQ sends to a site's project manager (FT/26-27/0001), recorded by the HQ accountant;
//              the project manager confirms he received it.
//   siteexp  — the project manager's day-to-day expenses (EX/26-27/0001) with an optional photo of the bill;
//              the accountant checks each: verified, query (PM answers and resubmits) or rejected.
// The site ledger = money received − expenses (not rejected) − cash purchases paid at the site.
// HQ right "site_accounts" (post: Accountant).

var expHeads = map[string]bool{"fuel": true, "food": true, "labour": true, "office": true, "rent": true, "repairs": true, "transport": true,
	"phone": true, "fees": true, "medical": true, "travel": true, "other": true}

func init() {
	collections["siteexp"] = true
	collections["sitefund"] = true
	collections["expreq"] = true // 9.56.0: the project manager asks HQ for an advance
	permLabels["site_accounts"] = "look after the site expense registers: send money to project managers and check their daily expenses"
	permLabels["advance_approve"] = "approve money requisitions forwarded by the expense controller"
	permLabels["expense_control"] = "monitor all imprest holders: verify, query or reject expenses and forward money requisitions to HQ for approval"
}

// siteExpVisible (9.58.0): the imprest holder, whoever entered it and whoever may enter for that holder see an entry;
// at HQ the administrator, the expense controller, the accountant and reports (within their sites); a site's project
// manager still sees his own site's register.
func siteExpVisible(u *User, col string, d *Doc) (bool, bool) {
	if col != "siteexp" && col != "sitefund" && col != "expreq" {
		return false, false
	}
	if d.Deleted || d.Data == nil {
		return true, true
	}
	h := expHolderOf(d.Data)
	if str(d.Data, "by") == u.ID || expMyKey(u, h) || expLinked(u, h) {
		return true, true
	}
	pid := str(d.Data, "projectId")
	if u.Role == "hq" {
		if isAdmin(u) {
			return true, true
		}
		if col == "expreq" && can(u, "advance_approve") {
			return true, true
		}
		return canAny(u, "site_accounts", "reports", "expense_control") && (pid == "hq" || inScope(u, pid)), true
	}
	return expPM(u) && pid == u.ProjectID, true
}

// the imprest holder of an entry: spentBy (expense) or holderId (money sent, requisition); entries made before
// 9.58.0 belong to the project manager of their site ("pm:<site>")
func expHolderOf(d map[string]any) string {
	if h := firstNonEmpty(str(d, "spentBy"), str(d, "holderId")); h != "" {
		return h
	}
	if p := str(d, "projectId"); p != "" && p != "hq" {
		return "pm:" + p
	}
	return ""
}

// is holder key h this login's own imprest?
func expMyKey(u *User, h string) bool {
	return h != "" && (h == u.ID || (expPM(u) && h == "pm:"+u.ProjectID))
}

// may u enter for holder h (linked to him under "Can enter for")?
func expLinked(u *User, h string) bool {
	for _, x := range u.ExpFor {
		if x == h {
			return true
		}
	}
	return false
}

// a login can hold an imprest: ticked "Holds an imprest", or a site's project manager / deputy
func expHolderOK(h *User) bool {
	// 9.78.1: a project manager always holds the imprest of his site
	return h != nil && h.Active && (h.Imprest || expPM(h))
}

// 9.62.0: a project manager not ticked "Holds an imprest" still holds the one he already has entries in
func expHasEntries(h *User) bool {
	for _, col := range []string{"sitefund", "siteexp", "expreq"} {
		for _, d := range st.Cols[col] {
			if d.Deleted || d.Data == nil {
				continue
			}
			if k := expHolderOf(d.Data); k == h.ID || k == "pm:"+h.ProjectID {
				return true
			}
		}
	}
	return false
}

// the HQ expense controller checks expenses and forwards requisitions; while nobody has that right, the accountant does it as before
func expController(u *User) bool {
	if isAdmin(u) || can(u, "expense_control") {
		return true
	}
	if !can(u, "site_accounts") {
		return false
	}
	for _, x := range st.Users {
		if x.Active && x.Role == "hq" && x.Access != nil && !x.Access.Admin && !x.Access.Viewer {
			for _, p := range x.Access.Perms {
				if p == "expense_control" {
					return false
				}
			}
		}
	}
	return true
}

func expPM(u *User) bool { return sitePM(u) || (u != nil && u.Role == "site" && u.SiteRole == "dpm") }

func expAmt(m map[string]any) (float64, error) {
	a, ok := m["amount"].(float64)
	if !ok || a <= 0 || a > 1e8 || math.IsNaN(a) {
		return 0, errors.New("Enter the amount.")
	}
	m["amount"] = math.Round(a*100) / 100
	return a, nil
}

var expSiteKeys = map[string]bool{"date": true, "head": true, "amount": true, "paidTo": true, "desc": true, "billNo": true, "payMode": true, "photos": true, "status": true, "answer": true, "at": true}
var expAcctKeys = map[string]bool{"status": true, "acctNote": true, "checkedBy": true, "checkedByName": true, "checkedAt": true, "head": true, "at": true}

// site logins and HQ logins go through the same rules (9.58.0)
func siteExpSiteCheck(u *User, op, col string, ex, patch, merged map[string]any) (map[string]any, error) {
	return merged, expWrite(u, op, col, ex, patch, merged)
}

func siteExpHqCheck(u *User, op, col string, ex, patch, merged map[string]any) error {
	return expWrite(u, op, col, ex, patch, merged)
}

func expWrite(u *User, op, col string, ex, patch, merged map[string]any) error {
	switch col {
	case "siteexp":
		return expEntryCheck(u, op, ex, patch, merged)
	case "sitefund":
		return expFundCheck(u, op, ex, patch, merged)
	}
	return mrqCheck(u, op, ex, patch, merged)
}

// where an imprest holder's entries are charged: his site, or HQ
func expSiteOf(h *User, given string) string {
	if h != nil && h.Role == "site" {
		return h.ProjectID
	}
	if h != nil && h.ImpSite != "" && docData("projects", h.ImpSite) != nil {
		return h.ImpSite // an HQ person holding the imprest for the factory or another site
	}
	if given != "" && given != "hq" && docData("projects", given) != nil {
		return given
	}
	return "hq"
}

// resolve and check the holder named on a new entry; u enters it
func expNewHolder(u *User, merged map[string]any, key string) (*User, error) {
	hid := str(merged, key)
	if hid == "" || hid == "pm:"+u.ProjectID {
		hid = u.ID
	}
	h := st.Users[hid]
	// 9.60.0: the administrator may charge any active person (HQ or site), imprest ticked or not
	if isAdmin(u) && h != nil && h.Active && !isViewer(h) {
		merged[key] = h.ID
		merged[key+"Name"] = h.Name
		merged["projectId"] = expSiteOf(h, str(merged, "projectId"))
		return h, nil
	}
	if !expHolderOK(h) {
		if hid == u.ID {
			return nil, errors.New("You do not hold an imprest. Ask the administrator to tick \"Holds an imprest\" in your login.")
		}
		return nil, errors.New("That person does not hold an imprest.")
	}
	if hid != u.ID && !isAdmin(u) && !expLinked(u, hid) {
		return nil, errors.New("You may enter only for yourself and the people linked to you under \"Can enter for\".")
	}
	merged[key] = h.ID
	merged[key+"Name"] = h.Name
	merged["projectId"] = expSiteOf(h, str(merged, "projectId"))
	return h, nil
}

// may u change this entry as its holder or as the person who entered it (or who may enter for the holder)?
func expOwnerSide(u *User, d map[string]any) bool {
	h := expHolderOf(d)
	return str(d, "by") == u.ID || expMyKey(u, h) || expLinked(u, h)
}

func expEntryCheck(u *User, op string, ex, patch, merged map[string]any) error {
	if op == "delete" {
		if isAdmin(u) || (ex != nil && str(ex, "status") == "submitted" && expOwnerSide(u, ex)) {
			return nil
		}
		return errors.New("A checked expense cannot be deleted.")
	}
	if ex == nil {
		if _, err := expNewHolder(u, merged, "spentBy"); err != nil {
			return err
		}
		merged["status"] = "submitted"
		merged["by"], merged["byName"] = u.ID, u.Name
		for _, k := range []string{"checkedBy", "checkedByName", "checkedAt", "acctNote"} {
			delete(merged, k)
		}
		return expValid(merged)
	}
	// checking: the expense controller (or the administrator)
	to, from := str(merged, "status"), str(ex, "status")
	if to != from && (to == "verified" || to == "rejected" || to == "query" || (to == "submitted" && (from == "verified" || from == "rejected"))) {
		if !expController(u) {
			return errNoPerm("expense_control")
		}
		if u.Role == "hq" && !isAdmin(u) && str(ex, "projectId") != "hq" && !inScope(u, str(ex, "projectId")) {
			return errors.New("This site is not in your list.")
		}
		for k := range patch {
			if !expAcctKeys[k] {
				return errors.New("The expense controller checks an expense; the person who spent it changes it.")
			}
		}
		if (to == "query" || to == "rejected") && strings.TrimSpace(str(merged, "acctNote")) == "" {
			return errors.New("Write the reason for the person who spent it.")
		}
		return expValid(merged)
	}
	// the holder's side: change it, or answer a query
	if !expOwnerSide(u, ex) && !isAdmin(u) {
		return errors.New("Only the person who spent it, or who entered it, can change this expense.")
	}
	stEx := str(ex, "status")
	if stEx != "submitted" && stEx != "query" && !isAdmin(u) {
		return errors.New("This expense has been checked; it can no longer be changed.")
	}
	for k := range patch {
		if !expSiteKeys[k] && !isAdmin(u) {
			return errors.New("Not allowed.")
		}
	}
	if s := str(merged, "status"); s != "submitted" && s != "query" && !isAdmin(u) {
		return errors.New("Not allowed.")
	}
	if stEx == "query" && len(patch) > 1 {
		merged["status"] = "submitted" // answered: back to the controller
	}
	merged["spentBy"], merged["spentByName"], merged["by"], merged["byName"] = ex["spentBy"], ex["spentByName"], ex["by"], ex["byName"]
	return expValid(merged)
}

func expValid(m map[string]any) error {
	if !expHeads[str(m, "head")] {
		return errors.New("Choose the expense head.")
	}
	if !dateRe.MatchString(str(m, "date")) {
		return errors.New("Enter the date.")
	}
	if d := str(m, "date"); d > time.Now().Add(36*time.Hour).Format("2006-01-02") {
		return errors.New("The date cannot be in the future.")
	}
	if _, err := expAmt(m); err != nil {
		return err
	}
	if strings.TrimSpace(str(m, "desc")) == "" {
		return errors.New("Write what the money was spent on.")
	}
	return nil
}

// money sent to an imprest holder: the accountant (or administrator) records it against an approved requisition;
// the holder confirms he received it
func expFundCheck(u *User, op string, ex, patch, merged map[string]any) error {
	if (ex != nil && ex["selfRecv"] == true) || (ex == nil && merged != nil && merged["selfRecv"] == true) {
		return expSelfRecvCheck(u, op, ex, patch, merged)
	}
	if (ex != nil && ex["opening"] == true) || (ex == nil && merged != nil && merged["opening"] == true) {
		return expOpeningCheck(u, op, ex, patch, merged)
	}
	if ex != nil && op == "update" && expMyKey(u, expHolderOf(ex)) {
		ackOnly := true
		for k := range patch {
			if k != "ackAt" && k != "ackBy" && k != "ackByName" && k != "ackNote" && k != "at" {
				ackOnly = false
			}
		}
		if ackOnly {
			merged["ackBy"], merged["ackByName"] = u.ID, u.Name
			if _, ok := merged["ackAt"]; !ok {
				merged["ackAt"] = float64(time.Now().UnixMilli())
			}
			return nil
		}
	}
	acct := isAdmin(u) || can(u, "site_accounts")
	if !acct {
		if u.Role == "site" {
			return errors.New("Money is sent by HQ; you can only confirm that you received it.")
		}
		return errNoPerm("site_accounts")
	}
	if op == "delete" {
		if ex != nil && ex["ackAt"] == nil {
			return nil
		}
		return errors.New("The holder has confirmed this money; it cannot be deleted.")
	}
	if ex != nil {
		if ex["ackAt"] != nil {
			for k := range patch {
				if k != "note" && k != "at" {
					return errors.New("The holder has confirmed this money; only the note can be changed.")
				}
			}
		}
		if !dateRe.MatchString(str(merged, "date")) {
			return errors.New("Enter the date.")
		}
		_, err := expAmt(merged)
		return err
	}
	// new: to a person
	if str(merged, "holderId") != "" {
		h := st.Users[str(merged, "holderId")]
		if !expHolderOK(h) && !(isAdmin(u) && h != nil && h.Active && !isViewer(h)) {
			return errors.New("Choose a person who holds an imprest.")
		}
		merged["holderName"] = h.Name
		merged["projectId"] = expSiteOf(h, str(merged, "projectId"))
	} else if p := str(merged, "projectId"); p == "" || docData("projects", p) == nil {
		return errors.New("Choose the person to send money to.")
	}
	if pid := str(merged, "projectId"); u.Role == "hq" && !isAdmin(u) && pid != "hq" && !inScope(u, pid) {
		return errors.New("This site is not in your list.")
	}
	if !isAdmin(u) { // 9.58.0: only against a money requisition approved at HQ
		rq := docData("expreq", str(merged, "reqId"))
		if rq == nil || str(rq, "status") != "approved" {
			return errors.New("Money is sent against an approved money requisition. Ask the holder to raise one; the administrator can send money directly.")
		}
		if expHolderOf(rq) != expHolderOf(merged) && !(str(merged, "holderId") == "" && str(rq, "projectId") == str(merged, "projectId")) {
			return errors.New("This requisition is for another person.")
		}
	}
	if !dateRe.MatchString(str(merged, "date")) {
		return errors.New("Enter the date.")
	}
	_, err := expAmt(merged)
	return err
}

// ---------- money requisitions (MRQ, 9.58.0; ADV before) ----------
// holder: requested → (expense controller) forwarded / returned / rejected → (HQ approver) approved / rejected
// → (accountant) paid. Returned goes back to the holder, who changes it and sends it again.
func mrqCheck(u *User, op string, ex, patch, merged map[string]any) error {
	if op == "delete" {
		if isAdmin(u) {
			return nil
		}
		return errors.New("A requisition is not deleted; cancel it instead.")
	}
	if ex == nil {
		if _, err := expNewHolder(u, merged, "holderId"); err != nil {
			return err
		}
		merged["status"] = "pending"
		merged["by"], merged["byName"] = u.ID, u.Name
		for _, k := range []string{"paidAmount", "fundId", "fundNo", "acctNote", "doneBy", "doneByName", "doneAt", "fwdAmount", "fwdNote", "fwdBy", "fwdByName", "fwdAt", "apprAmount", "apprNote", "apprBy", "apprByName", "apprAt"} {
			delete(merged, k)
		}
		if _, err := expAmt(merged); err != nil {
			return err
		}
		if strings.TrimSpace(str(merged, "purpose")) == "" {
			return errors.New("Write what the money is needed for.")
		}
		if !dateRe.MatchString(str(merged, "date")) {
			return errors.New("Enter the date.")
		}
		return nil
	}
	from, to := str(ex, "status"), str(merged, "status")
	owner := expOwnerSide(u, ex)
	// the holder: cancel, or change and send again after it was returned
	if owner && (to == "cancelled" || (from == "returned" && to == "pending")) {
		if to == "cancelled" {
			if from != "pending" && from != "returned" {
				return errors.New("HQ has already taken this requisition up.")
			}
			return nil
		}
		for k := range patch {
			switch k {
			case "status", "amount", "purpose", "needBy", "breakup", "answer", "balThen", "at":
			default:
				return errors.New("Not allowed.")
			}
		}
		_, err := expAmt(merged)
		return err
	}
	if owner && !expController(u) && !can(u, "advance_approve") && !can(u, "site_accounts") {
		return errors.New("A requisition with HQ can only be cancelled; make a new one for a different amount.")
	}
	for k := range patch {
		switch k {
		case "status", "paidAmount", "fundId", "fundNo", "acctNote", "doneBy", "doneByName", "doneAt", "at",
			"fwdAmount", "fwdNote", "fwdBy", "fwdByName", "fwdAt", "apprAmount", "apprNote", "apprBy", "apprByName", "apprAt":
		default:
			return errors.New("HQ only processes a requisition.")
		}
	}
	scoped := isAdmin(u) || str(ex, "projectId") == "hq" || inScope(u, str(ex, "projectId"))
	ctl := expController(u) && scoped
	acct := (isAdmin(u) || can(u, "site_accounts")) && scoped
	appr := isAdmin(u) || can(u, "advance_approve")
	switch {
	case from == "pending" && to == "forwarded":
		if !ctl {
			return errNoPerm("expense_control")
		}
		if a, ok := merged["fwdAmount"].(float64); !ok || a <= 0 {
			return errors.New("Enter the amount you recommend.")
		}
		merged["fwdBy"], merged["fwdByName"] = u.ID, u.Name
	case from == "pending" && (to == "returned" || to == "rejected"):
		if !ctl {
			return errNoPerm("expense_control")
		}
		if strings.TrimSpace(str(merged, "acctNote")) == "" {
			return errors.New("Write the reason for the holder.")
		}
	case from == "forwarded" && (to == "approved" || to == "rejected"):
		if !appr {
			return errNoPerm("advance_approve")
		}
		if !isAdmin(u) && str(ex, "fwdBy") == u.ID {
			return errors.New("You forwarded this requisition; another person at HQ approves it.")
		}
		if to == "approved" {
			if a, ok := merged["apprAmount"].(float64); !ok || a <= 0 {
				return errors.New("Enter the amount approved.")
			}
		} else if strings.TrimSpace(str(merged, "apprNote")) == "" {
			return errors.New("Write the reason for the holder.")
		}
		merged["apprBy"], merged["apprByName"] = u.ID, u.Name
	case (from == "approved" || (from == "pending" && isAdmin(u))) && to == "paid":
		if !acct {
			return errNoPerm("site_accounts")
		}
		if str(merged, "fundId") == "" || docData("sitefund", str(merged, "fundId")) == nil {
			return errors.New("Record the money sent first.")
		}
	case from == to:
		if !acct && !appr && !ctl {
			return errNoPerm("site_accounts")
		}
	default:
		if from == "pending" && to == "paid" {
			return errors.New("The requisition goes to the expense controller and HQ approval first; it is paid after HQ approves it.")
		}
		return errors.New("This step is not allowed now.")
	}
	return nil
}

// ---------- opening balance of an imprest (9.66.0) ----------
// When a person starts using Cash expenses he says what he already has: an advance with him (cash in hand),
// or an amount due to him (he spent his own money — negative). Declared once by him (or whoever enters for
// him); the expense controller confirms or rejects it. Entered by the controller, accountant or
// administrator it is confirmed at once.
func expOpeningCheck(u *User, op string, ex, patch, merged map[string]any) error {
	hqSide := isAdmin(u) || expController(u) || can(u, "site_accounts")
	if op == "delete" {
		if isAdmin(u) || (ex != nil && str(ex, "status") == "declared" && expOwnerSide(u, ex)) {
			return nil
		}
		return errors.New("A confirmed opening balance cannot be deleted.")
	}
	valid := func() error {
		switch str(merged, "dir") {
		case "none":
			merged["amount"] = float64(0)
		case "with", "due":
			if _, err := expAmt(merged); err != nil {
				return err
			}
		default:
			return errors.New("Choose: advance with him, amount due to him, or nothing.")
		}
		if !dateRe.MatchString(str(merged, "date")) {
			return errors.New("Enter the date.")
		}
		return nil
	}
	if ex == nil {
		hid := str(merged, "holderId")
		if hid == "" {
			hid = u.ID
		}
		var h *User
		if hqSide && hid != u.ID {
			if h = st.Users[hid]; h == nil || !h.Active {
				return errors.New("Choose the person.")
			}
			merged["holderId"], merged["holderName"] = h.ID, h.Name
			merged["projectId"] = expSiteOf(h, str(merged, "projectId"))
		} else {
			merged["holderId"] = hid
			var err error
			if h, err = expNewHolder(u, merged, "holderId"); err != nil {
				return err
			}
		}
		for _, d := range st.Cols["sitefund"] {
			if !d.Deleted && d.Data != nil && d.Data["opening"] == true && str(d.Data, "status") != "rejected" && expHolderOf(d.Data) == h.ID {
				return errors.New("The opening balance of " + h.Name + " is already entered. Ask the expense controller to correct it.")
			}
		}
		merged["status"] = "declared"
		if hqSide {
			merged["status"] = "confirmed"
			merged["confBy"], merged["confByName"] = u.ID, u.Name
		}
		merged["by"], merged["byName"] = u.ID, u.Name
		merged["ackAt"] = float64(time.Now().UnixMilli())
		merged["ackBy"], merged["ackByName"] = h.ID, h.Name
		return valid()
	}
	if hqSide && (u.ID != str(ex, "holderId") || isAdmin(u)) {
		for k := range patch {
			switch k {
			case "status", "confNote", "confBy", "confByName", "confAt", "amount", "dir", "date", "note", "at":
			default:
				return errors.New("Not allowed.")
			}
		}
		if s := str(merged, "status"); s != "declared" && s != "confirmed" && s != "rejected" {
			return errors.New("Not allowed.")
		}
		if str(merged, "status") == "rejected" && strings.TrimSpace(str(merged, "confNote")) == "" {
			return errors.New("Write the reason for the holder.")
		}
		if str(merged, "status") != str(ex, "status") {
			merged["confBy"], merged["confByName"] = u.ID, u.Name
		}
		return valid()
	}
	if !expOwnerSide(u, ex) {
		return errors.New("Not allowed.")
	}
	if str(ex, "status") != "declared" {
		return errors.New("The expense controller has already confirmed this; ask him to correct it.")
	}
	for k := range patch {
		switch k {
		case "amount", "dir", "date", "note", "at":
		default:
			return errors.New("Not allowed.")
		}
	}
	return valid()
}

// ---------- money received without a requisition (9.78.0) ----------
// A project manager or another imprest holder is sometimes handed cash directly (by a director, the
// client, another site). He — or someone who enters for him — records it himself: it counts in his
// imprest at once and waits for the expense controller (or the accountant / administrator) to confirm
// it; if they reject it, it no longer counts. Once confirmed only the administrator changes or removes it.
func expSelfRecvCheck(u *User, op string, ex, patch, merged map[string]any) error {
	hqSide := isAdmin(u) || expController(u) || can(u, "site_accounts")
	if op == "delete" {
		if isAdmin(u) || (ex != nil && str(ex, "status") == "pending" && (expOwnerSide(u, ex) || str(ex, "by") == u.ID)) {
			return nil
		}
		return errors.New("Checked money cannot be deleted; ask the administrator.")
	}
	valid := func() error {
		if _, err := expAmt(merged); err != nil {
			return err
		}
		if !dateRe.MatchString(str(merged, "date")) {
			return errors.New("Enter the date.")
		}
		if strings.TrimSpace(str(merged, "from")) == "" {
			return errors.New("Write from whom the money was received.")
		}
		return nil
	}
	if ex == nil {
		if _, err := expNewHolder(u, merged, "holderId"); err != nil {
			return err
		}
		merged["selfRecv"] = true
		merged["status"] = "pending"
		merged["by"], merged["byName"] = u.ID, u.Name
		merged["ackAt"], merged["ackBy"], merged["ackByName"] = float64(time.Now().UnixMilli()), u.ID, u.Name // he has it in hand
		for _, k := range []string{"confBy", "confByName", "confAt", "confNote", "reqId"} {
			delete(merged, k)
		}
		return valid()
	}
	from, to := str(ex, "status"), str(merged, "status")
	if isAdmin(u) {
		if from != to && (to == "confirmed" || to == "rejected") {
			if to == "rejected" && strings.TrimSpace(str(merged, "confNote")) == "" {
				return errors.New("Write why it is rejected.")
			}
			merged["confBy"], merged["confByName"], merged["confAt"] = u.ID, u.Name, float64(time.Now().UnixMilli())
		}
		return valid()
	}
	if hqSide && from == "pending" && (to == "confirmed" || to == "rejected") {
		if str(ex, "by") == u.ID || expOwnerSide(u, ex) {
			return errors.New("Someone else confirms money you recorded yourself.")
		}
		for k := range patch {
			switch k {
			case "status", "confBy", "confByName", "confAt", "confNote", "at":
			default:
				return errors.New("Confirm or reject only; the holder corrects the entry.")
			}
		}
		if to == "rejected" && strings.TrimSpace(str(merged, "confNote")) == "" {
			return errors.New("Write why it is rejected.")
		}
		merged["confBy"], merged["confByName"], merged["confAt"] = u.ID, u.Name, float64(time.Now().UnixMilli())
		return nil
	}
	if from == "pending" && to == "pending" && (expOwnerSide(u, ex) || str(ex, "by") == u.ID) {
		for k := range patch {
			switch k {
			case "amount", "date", "from", "mode", "ref", "note", "photos", "at":
			default:
				return errors.New("Only the amount, date, from whom, mode, reference, note and photo can be changed.")
			}
		}
		return valid()
	}
	if from != "pending" {
		return errors.New("This money is already checked; only the administrator can change it.")
	}
	return errors.New("Only the holder corrects it; the expense controller confirms or rejects it.")
}

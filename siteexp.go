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
	permLabels["advance_approve"] = "approve advance requests of project managers forwarded by the accountant"
}

// siteExpVisible: a site sees only its own register (project manager); at HQ the accountant, reports and the administrator.
func siteExpVisible(u *User, col string, d *Doc) (bool, bool) {
	if col != "siteexp" && col != "sitefund" && col != "expreq" {
		return false, false
	}
	if d.Deleted || d.Data == nil {
		return true, true
	}
	if u.Role == "hq" {
		if isAdmin(u) {
			return true, true
		}
		if col == "expreq" && can(u, "advance_approve") {
			return true, true
		}
		return canAny(u, "site_accounts", "reports") && inScope(u, str(d.Data, "projectId")), true
	}
	return expPM(u) && str(d.Data, "projectId") == u.ProjectID, true
}

// the project manager, his deputy or the site head keeps the register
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

// the project manager writes his expenses and confirms money received
func siteExpSiteCheck(u *User, op, col string, ex, patch, merged map[string]any) (map[string]any, error) {
	if !expPM(u) {
		return nil, errors.New("Only the project manager keeps the site expense register.")
	}
	if (merged != nil && str(merged, "projectId") != u.ProjectID) || (ex != nil && str(ex, "projectId") != u.ProjectID) {
		return nil, errors.New("This belongs to another site.")
	}
	if col == "expreq" {
		return advSiteCheck(u, op, ex, patch, merged)
	}
	if col == "sitefund" {
		if op != "update" || ex == nil {
			return nil, errors.New("Money is sent by HQ.")
		}
		for k := range patch {
			if k != "ackAt" && k != "ackBy" && k != "ackByName" && k != "ackNote" && k != "at" {
				return nil, errors.New("You can only confirm that you received it.")
			}
		}
		merged["ackBy"], merged["ackByName"] = u.ID, u.Name
		if _, ok := merged["ackAt"]; !ok {
			merged["ackAt"] = float64(time.Now().UnixMilli())
		}
		return merged, nil
	}
	// siteexp
	if op == "delete" {
		if ex != nil && str(ex, "status") == "submitted" && str(ex, "by") == u.ID {
			return merged, nil
		}
		return nil, errors.New("A checked expense cannot be deleted.")
	}
	if ex != nil {
		st := str(ex, "status")
		if st != "submitted" && st != "query" {
			return nil, errors.New("This expense has been checked by the accountant; it can no longer be changed.")
		}
		for k := range patch {
			if !expSiteKeys[k] {
				return nil, errors.New("Not allowed.")
			}
		}
		if s := str(merged, "status"); s != "submitted" && s != "query" {
			return nil, errors.New("Not allowed.")
		}
		if st == "query" && str(merged, "status") == "query" && len(patch) > 1 {
			merged["status"] = "submitted" // answered: back to the accountant
		}
	} else {
		merged["status"] = "submitted"
		merged["by"], merged["byName"] = u.ID, u.Name
		delete(merged, "checkedBy")
		delete(merged, "checkedAt")
		delete(merged, "acctNote")
	}
	return merged, expValid(merged)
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

// HQ: the accountant (or administrator) sends money and checks expenses
func siteExpHqCheck(u *User, op, col string, ex, patch, merged map[string]any) error {
	if isAdmin(u) {
		if col == "siteexp" && merged != nil {
			return expValid(merged)
		}
		return nil
	}
	if err := need(u, "site_accounts"); err != nil {
		return err
	}
	pid := str(merged, "projectId")
	if merged == nil && ex != nil {
		pid = str(ex, "projectId")
	}
	if !inScope(u, pid) {
		return errors.New("This site is not in your list.")
	}
	if col == "expreq" {
		return advHqCheck(u, op, ex, patch, merged)
	}
	if col == "sitefund" {
		if op == "delete" {
			if ex != nil && ex["ackAt"] == nil {
				return nil
			}
			return errors.New("The project manager has confirmed this money; it cannot be deleted.")
		}
		if ex != nil && ex["ackAt"] != nil {
			for k := range patch {
				if k != "note" && k != "at" {
					return errors.New("The project manager has confirmed this money; only the note can be changed.")
				}
			}
		}
		if str(merged, "projectId") == "" || docData("projects", str(merged, "projectId")) == nil {
			return errors.New("Choose the site.")
		}
		if !dateRe.MatchString(str(merged, "date")) {
			return errors.New("Enter the date.")
		}
		_, err := expAmt(merged)
		return err
	}
	// siteexp: HQ only checks
	if op == "delete" || ex == nil {
		return errors.New("Expenses are entered by the project manager.")
	}
	for k := range patch {
		if !expAcctKeys[k] {
			return errors.New("The accountant checks an expense; the project manager changes it.")
		}
	}
	switch str(merged, "status") {
	case "verified", "query", "rejected", "submitted":
	default:
		return errors.New("Unknown status.")
	}
	if (str(merged, "status") == "query" || str(merged, "status") == "rejected") && strings.TrimSpace(str(merged, "acctNote")) == "" {
		return errors.New("Write the reason for the project manager.")
	}
	return expValid(merged)
}

// ---------- advance requests (9.56.0) ----------
// The project manager asks for money (ADV/26-27/0001): amount, needed by, what for, a break-up by head.
// The accountant processes it: sends money (a sitefund entry linked to the request) or rejects it.

func advSiteCheck(u *User, op string, ex, patch, merged map[string]any) (map[string]any, error) {
	if op == "delete" {
		return nil, errors.New("Cancel the request instead.")
	}
	if ex == nil {
		merged["status"] = "pending"
		merged["by"], merged["byName"] = u.ID, u.Name
		for _, k := range []string{"paidAmount", "fundId", "fundNo", "acctNote", "doneBy", "doneByName", "doneAt"} {
			delete(merged, k)
		}
		if _, err := expAmt(merged); err != nil {
			return nil, err
		}
		if strings.TrimSpace(str(merged, "purpose")) == "" {
			return nil, errors.New("Write what the money is needed for.")
		}
		if !dateRe.MatchString(str(merged, "date")) {
			return nil, errors.New("Enter the date.")
		}
		return merged, nil
	}
	if str(ex, "status") != "pending" {
		return nil, errors.New("The accountant has already processed this request.")
	}
	for k := range patch {
		if k != "status" && k != "cancelNote" && k != "at" {
			return nil, errors.New("A request can only be cancelled; make a new one for a different amount.")
		}
	}
	if str(merged, "status") != "cancelled" {
		return nil, errors.New("Not allowed.")
	}
	return merged, nil
}

func advHqCheck(u *User, op string, ex, patch, merged map[string]any) error {
	if op == "delete" {
		if isAdmin(u) {
			return nil
		}
		return errors.New("A request is not deleted.")
	}
	if ex == nil {
		return errors.New("The project manager asks for an advance.")
	}
	for k := range patch {
		switch k {
		case "status", "paidAmount", "fundId", "fundNo", "acctNote", "doneBy", "doneByName", "doneAt", "at",
			"fwdAmount", "fwdNote", "fwdBy", "fwdByName", "fwdAt", "apprAmount", "apprNote", "apprBy", "apprByName", "apprAt":
		default:
			return errors.New("The accountant only processes a request.")
		}
	}
	from, to := str(ex, "status"), str(merged, "status")
	acct := isAdmin(u) || (can(u, "site_accounts") && inScope(u, str(ex, "projectId")))
	appr := isAdmin(u) || can(u, "advance_approve")
	// 9.57.0: pending → forwarded (accountant) → approved / rejected (HQ approver) → paid (accountant)
	switch {
	case from == "pending" && to == "forwarded":
		if !acct {
			return errNoPerm("site_accounts")
		}
		if a, ok := merged["fwdAmount"].(float64); !ok || a <= 0 {
			return errors.New("Enter the amount you recommend.")
		}
	case from == "forwarded" && (to == "approved" || to == "rejected"):
		if !appr {
			return errNoPerm("advance_approve")
		}
		if to == "approved" {
			if a, ok := merged["apprAmount"].(float64); !ok || a <= 0 {
				return errors.New("Enter the amount approved.")
			}
		} else if strings.TrimSpace(str(merged, "apprNote")) == "" {
			return errors.New("Write the reason for the project manager.")
		}
	case from == "pending" && to == "rejected":
		if !acct {
			return errNoPerm("site_accounts")
		}
		if strings.TrimSpace(str(merged, "acctNote")) == "" {
			return errors.New("Write the reason for the project manager.")
		}
	case (from == "approved" || (from == "pending" && isAdmin(u))) && to == "paid":
		if !acct {
			return errNoPerm("site_accounts")
		}
		if str(merged, "fundId") == "" || docData("sitefund", str(merged, "fundId")) == nil {
			return errors.New("Record the money sent first.")
		}
	case from == to:
		if !acct && !appr {
			return errNoPerm("site_accounts")
		}
	default:
		if from == "pending" && to == "paid" {
			return errors.New("Forward the request for approval first; it is paid after HQ approves it.")
		}
		return errors.New("This step is not allowed now.")
	}
	return nil
}

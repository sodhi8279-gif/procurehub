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
	permLabels["site_accounts"] = "look after the site expense registers: send money to project managers and check their daily expenses"
}

// siteExpVisible: a site sees only its own register (project manager); at HQ the accountant, reports and the administrator.
func siteExpVisible(u *User, col string, d *Doc) (bool, bool) {
	if col != "siteexp" && col != "sitefund" {
		return false, false
	}
	if d.Deleted || d.Data == nil {
		return true, true
	}
	if u.Role == "hq" {
		if isAdmin(u) {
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

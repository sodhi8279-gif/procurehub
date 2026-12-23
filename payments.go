package main

// Payments (9.84.0): money paid by the company to vendors, contractors and others, kept as one register.
//
// Collection "payments", kind "pay" (a payment) or "bill" (a bill or due of an "other" payee — vendors
// and contractors already have their bills: goods received against POs, approved sub-contract bills).
//   to "vendor"     vendorId, optional poId (on account when empty)
//   to "contractor" projectId + headId (the site's contractor), optional billId (a sub-contract bill SB/…)
//   to "other"      payee (name) and head (transport, consultant, labour, rent, electricity, …)
// amount, tds, date, mode, ref, note; by/byName stamped by the server.
//
// HQ only: the administrator and people with the right "payments" enter and change them; people with
// "site_accounts" or "reports" see them (and viewers).

import (
	"errors"
	"strings"
)

func init() {
	collections["payments"] = true
	permLabels["payments"] = "enter payments to vendors, contractors and others"
}

func paymentsVisible(u *User, col string, d *Doc) (bool, bool) {
	if col != "payments" {
		return false, false
	}
	if u == nil || u.Role != "hq" {
		return false, true
	}
	if d.Deleted || d.Data == nil {
		return true, true
	}
	if isAdmin(u) || isViewer(u) || canAny(u, "payments", "site_accounts", "reports") {
		if pid := str(d.Data, "projectId"); pid != "" && !isAdmin(u) && !inScope(u, pid) {
			return false, true
		}
		return true, true
	}
	return false, true
}

func paymentsCheck(u *User, op string, ex, patch, merged map[string]any) error {
	if u == nil || u.Role != "hq" || isViewer(u) || !(isAdmin(u) || can(u, "payments")) {
		return errors.New("Only the administrator or HQ people with the right to enter payments do this.")
	}
	if op == "delete" {
		return nil
	}
	if ex != nil && (str(ex, "to") != str(merged, "to") || str(ex, "kind") != str(merged, "kind")) {
		return errors.New("A payment cannot change whom it is to; delete it and enter it again.")
	}
	k := str(merged, "kind")
	if k == "" {
		k = "pay"
		merged["kind"] = k
	}
	if k != "pay" && k != "bill" {
		return errors.New("Unknown entry.")
	}
	switch str(merged, "to") {
	case "vendor":
		if docData("vendors", str(merged, "vendorId")) == nil {
			return errors.New("Choose the vendor.")
		}
	case "contractor":
		pid := str(merged, "projectId")
		if docData("projects", pid) == nil {
			return errors.New("Choose the site.")
		}
		if strings.TrimSpace(str(merged, "headId")) == "" {
			return errors.New("Choose the contractor.")
		}
		if b := str(merged, "billId"); b != "" {
			bd := docData("subcon", b)
			if bd == nil || str(bd, "kind") != "bill" || str(bd, "headId") != str(merged, "headId") {
				return errors.New("That bill is not this contractor's.")
			}
			if s := str(bd, "status"); s != "approved" && s != "paid" {
				return errors.New("Only an approved bill can be paid.")
			}
		}
	case "other":
		if strings.TrimSpace(str(merged, "payee")) == "" {
			return errors.New("Enter whom the payment is to.")
		}
	default:
		return errors.New("Choose whom the payment is to.")
	}
	if k == "bill" && str(merged, "to") != "other" {
		return errors.New("Bills of vendors and contractors come from their purchase orders and running bills.")
	}
	a, ok := merged["amount"].(float64)
	if !ok || a <= 0 || a > 1e10 {
		return errors.New("Enter the amount.")
	}
	if t, ok := merged["tds"].(float64); ok && (t < 0 || t > a*1.5) {
		return errors.New("Check the TDS.")
	}
	if !dateRe.MatchString(str(merged, "date")) {
		return errors.New("Enter the date.")
	}
	if ex == nil {
		merged["by"], merged["byName"] = u.ID, u.Name
	}
	return nil
}

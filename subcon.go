package main

import (
	"errors"
	"math"
	"reflect"
	"strings"
	"time"
)

// Sub-contract works (9.82.0) — collection "subcon", one record per:
//   kind "work"  — a piece of work at a site: name, category, unit, tentative quantity, rate;
//   kind "agr"   — a work agreement with a contractor (a site head): the works allotted to him, each
//                  by quantity × rate or as a lump sum, with retention for testing & commissioning,
//                  TDS and GST;
//   kind "bill"  — a running bill on an agreement: work done up to date (by quantity or by % of the
//                  work), less material issued from our stores, retention, TDS and other deductions.
// Who: the administrator; HQ people with "subcon" (for their sites); the site's project manager and
// deputy. A bill is approved by the administrator or HQ people with "subcon_approve" (not by the one who
// made it); an approved bill is locked — only marked paid (administrator / site accounts).

func init() { collections["subcon"] = true }

func subconWriter(u *User, pid string) bool {
	if isAdmin(u) {
		return true
	}
	if u.Role == "hq" {
		return (can(u, "subcon") || can(u, "subcon_approve")) && inScope(u, pid)
	}
	if u.Role == "site" && expPM(u) {
		if u.ProjectID == pid {
			return true
		}
		for _, s := range u.Sites {
			if s == pid {
				return true
			}
		}
	}
	return false
}

func subconApprover(u *User, pid string) bool {
	return isAdmin(u) || (u.Role == "hq" && can(u, "subcon_approve") && inScope(u, pid))
}

func subconVisible(u *User, col string, d *Doc) (bool, bool) {
	if col != "subcon" {
		return false, false
	}
	if d.Deleted || d.Data == nil {
		return true, true
	}
	pid := str(d.Data, "projectId")
	if subconWriter(u, pid) || (u.Role == "hq" && canAny(u, "site_accounts", "reports") && inScope(u, pid)) {
		return true, true
	}
	return false, true
}

func subconNum(m map[string]any, k string, max float64) error {
	if v, ok := m[k]; ok && v != nil {
		f, ok := v.(float64)
		if !ok || math.IsNaN(f) || f < 0 || f > max {
			return errors.New("Check the number in " + k + ".")
		}
	}
	return nil
}

func subconCheck(u *User, op string, ex, patch, merged map[string]any) error {
	pid := str(merged, "projectId")
	if merged == nil && ex != nil {
		pid = str(ex, "projectId")
	}
	if ex != nil && str(ex, "projectId") != pid {
		return errors.New("A record cannot move to another site.")
	}
	if docData("projects", pid) == nil {
		return errors.New("Choose the site.")
	}
	payOnly := u != nil && u.Role == "hq" && canAny(u, "payments", "site_accounts") && ex != nil && str(merged, "status") == "paid" &&
		onlyPatch(patch, "status", "paidAt", "paidBy", "paidByName", "payRef", "payDate", "at")
	if !subconWriter(u, pid) && !payOnly {
		return errors.New("Only the project manager, the administrator or HQ people with sub-contract rights handle sub-contract works.")
	}
	kind := str(merged, "kind")
	if merged == nil {
		kind = str(ex, "kind")
	}
	if ex != nil && str(ex, "kind") != kind {
		return errors.New("The record type cannot change.")
	}
	switch kind {
	case "work", "agr", "bill":
	default:
		return errors.New("Unknown sub-contract record.")
	}
	if kind == "bill" && ex != nil {
		from := str(ex, "status")
		to := str(merged, "status")
		if op == "delete" {
			if isAdmin(u) || from == "draft" || from == "" {
				return nil
			}
			return errors.New("Only a draft bill can be deleted.")
		}
		switch {
		case from == "approved" || from == "paid":
			// locked: only the payment can be recorded
			for k := range patch {
				switch k {
				case "status", "paidAt", "paidBy", "paidByName", "payRef", "payDate", "at":
				default:
					if !isAdmin(u) {
						return errors.New("An approved bill cannot be changed.")
					}
				}
			}
			if to == "paid" && from != "paid" && !(isAdmin(u) || canAny(u, "site_accounts", "payments")) {
				return errors.New("The administrator or the accountant records the payment.")
			}
			return nil
		case to == "paid":
			return errors.New("Approve the bill before recording the payment.")
		case to == "approved":
			if from != "submitted" {
				return errors.New("Send the bill for approval first.")
			}
			merged["apprBy"], merged["apprByName"], merged["apprAt"] = u.ID, u.Name, float64(time.Now().UnixMilli())
			if !subconApprover(u, pid) {
				return errors.New("The administrator or HQ people with the right to approve sub-contract bills approve it.")
			}
			if str(ex, "by") == u.ID && !isAdmin(u) {
				return errors.New("Someone else approves a bill you made.")
			}
		case to == "rejected":
			if !subconApprover(u, pid) {
				return errors.New("Only an approver sends a bill back.")
			}
			if strings.TrimSpace(str(merged, "rejNote")) == "" {
				return errors.New("Write why the bill is sent back.")
			}
		}
	}
	if op == "delete" {
		id := ""
		for did, d := range st.Cols["subcon"] {
			if d != nil && d.Data != nil && reflect.ValueOf(d.Data).Pointer() == reflect.ValueOf(ex).Pointer() {
				id = did
			}
		}
		for did, d := range st.Cols["subcon"] {
			if id == "" || d == nil || d.Deleted || d.Data == nil || did == id {
				continue
			}
			if kind == "agr" && str(d.Data, "kind") == "bill" && str(d.Data, "agrId") == id {
				return errors.New("This agreement has bills; it cannot be deleted.")
			}
			if kind == "work" && str(d.Data, "kind") == "agr" {
				for _, l := range anyList(d.Data["lines"]) {
					if m, ok := l.(map[string]any); ok && str(m, "wid") == id {
						return errors.New("This work is in an agreement; it cannot be removed.")
					}
				}
			}
		}
		return nil
	}
	if strings.TrimSpace(firstNonEmpty(str(merged, "name"), str(merged, "no"), str(merged, "headId"))) == "" {
		return errors.New("Enter the name.")
	}
	for _, k := range []string{"qty", "rate", "retPct", "tdsPct", "gstPct", "pct"} {
		if err := subconNum(merged, k, 1e10); err != nil {
			return err
		}
	}
	if kind == "agr" && strings.TrimSpace(str(merged, "headId")) == "" {
		return errors.New("Choose the contractor.")
	}
	if kind == "bill" {
		if strings.TrimSpace(str(merged, "agrId")) == "" {
			return errors.New("Choose the agreement.")
		}
		if ex == nil && str(merged, "status") == "approved" {
			return errors.New("A new bill is saved as a draft or sent for approval first.")
		}
		if ex == nil {
			merged["by"], merged["byName"] = u.ID, u.Name
		}
	}
	return nil
}

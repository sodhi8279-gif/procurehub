package main

// Plant & fleet (9.30.0): each site's infrastructure (plants, machines, site offices …) and
// vehicles, owned or hired (date of hire and monthly rent), fuel (daily register, fuel slips to
// pumps, fuel bought into the site tank and issued from it), fuel pumps with their payments,
// rent payments to the owners of hired vehicles and machines, and the monthly bills.
//
// Collections (all carry projectId = the site; "" = HQ / common):
//   assets     kind "infra" | "vehicle"
//   pumps      fuel pumps (projectIds = sites it serves; empty = all)
//   fuel       kind "slip" (slip to a pump, filled into a vehicle) | "tankin" (bought into the site
//              tank) | "issue" (from the site tank to a vehicle, machine or other use)
//   fleetpay   payments: to "pump" (pumpId) or "asset" (assetId, hire rent)
//   fleetbills monthly bills: kind "rent" (assetId) | "pump" (pumpId), month "YYYY-MM"
//
// HQ rights: fleet_view (see), fleet_edit (infrastructure, vehicles, pumps), fuel (fuel register
// and slips), fleet_pay (payments and bills). At a site: everyone records fuel and slips; the
// project manager (or deputy) also keeps infrastructure, vehicles, payments and bills.

import (
	"errors"
	"log"
	"net/http"
	"strings"
)

var fleetCols = map[string]bool{"assets": true, "pumps": true, "fuel": true, "fleetpay": true, "fleetbills": true}

func init() {
	for c := range fleetCols {
		collections[c] = true
	}
	permLabels["fleet_view"] = "see infrastructure, vehicles and fuel"
	permLabels["fleet_edit"] = "keep infrastructure, vehicles and fuel pumps"
	permLabels["fuel"] = "record fuel and issue fuel slips"
	permLabels["fleet_pay"] = "enter pump and rent payments, monthly bills"
}

func pumpServes(d map[string]any, pid string) bool {
	ps := anyList(d["projectIds"])
	if len(ps) == 0 {
		return true
	}
	for _, p := range ps {
		if s, _ := p.(string); s == pid {
			return true
		}
	}
	return false
}

// fleetVisible: handled=false leaves the decision to the normal rules.
func fleetVisible(u *User, col string, d *Doc) (bool, bool) {
	if !fleetCols[col] {
		return false, false
	}
	if d.Deleted || d.Data == nil {
		return true, true
	}
	if u.Role == "hq" {
		if isAdmin(u) {
			return true, true
		}
		if !canAny(u, "fleet_view", "fleet_edit", "fuel", "fleet_pay") {
			return false, true
		}
		if col == "pumps" {
			return true, true
		}
		p := str(d.Data, "projectId")
		return p == "" || inScope(u, p), true
	}
	if col == "pumps" {
		return pumpServes(d.Data, u.ProjectID), true
	}
	return str(d.Data, "projectId") == u.ProjectID, true
}

func fleetNum(m map[string]any, keys ...string) error {
	for _, k := range keys {
		if v, ok := m[k]; ok && v != nil && v != "" {
			f, isNum := v.(float64)
			if !isNum || f < 0 || f > 1e10 {
				return errors.New("Enter a valid number for " + k + ".")
			}
		}
	}
	return nil
}

func fleetValid(col string, m map[string]any) error {
	if m == nil {
		return nil
	}
	switch col {
	case "assets":
		k := str(m, "kind")
		if k != "infra" && k != "vehicle" && k != "accom" {
			return errors.New("Choose infrastructure, vehicle or accommodation.")
		}
		if k == "accom" && str(m, "own") == "hired" {
			if strings.TrimSpace(str(m, "ownerName")) == "" {
				return errors.New("Enter the owner's name.")
			}
			if str(m, "hireFrom") == "" {
				return errors.New("Enter the date the rent starts.")
			}
			if fnum(m["rent"]) <= 0 {
				return errors.New("Enter the monthly rent.")
			}
		}
		if strings.TrimSpace(str(m, "name")) == "" && strings.TrimSpace(str(m, "regNo")) == "" {
			return errors.New("Enter the name or registration number.")
		}
		if o := str(m, "own"); o != "owned" && o != "hired" {
			return errors.New("Choose owned or hired.")
		}
		if q, ok := m["qty"].(float64); ok && q <= 0 { // 9.72.0: quantity of an infrastructure item
			return errors.New("Enter the quantity (1 or more).")
		}
		return fleetNum(m, "rent", "value", "openMeter", "dayRent", "qty", "deposit", "area", "rooms", "dueDay")
	case "pumps":
		if strings.TrimSpace(str(m, "name")) == "" {
			return errors.New("Enter the pump name.")
		}
		return fleetNum(m, "dieselRate", "petrolRate", "openBal", "creditDays")
	case "fuel":
		switch str(m, "kind") {
		case "slip", "tankin", "issue", "opening":
		default:
			return errors.New("Unknown fuel entry.")
		}
		if str(m, "date") == "" {
			return errors.New("Enter the date.")
		}
		return fleetNum(m, "litres", "rate", "amount", "meter", "reqLitres")
	case "fleetpay":
		if t := str(m, "to"); t != "pump" && t != "asset" {
			return errors.New("Choose whom the payment is to.")
		}
		if fnum(m["amount"]) <= 0 {
			return errors.New("Enter the amount paid.")
		}
		return fleetNum(m, "amount", "tds")
	case "fleetbills":
		if k := str(m, "kind"); k != "rent" && k != "pump" {
			return errors.New("Unknown bill.")
		}
		if len(str(m, "month")) != 7 {
			return errors.New("Choose the month.")
		}
		return fleetNum(m, "amount", "days", "deduct", "extra")
	}
	return nil
}

// fleetHqCheck: HQ users other than administrators.
func fleetHqCheck(u *User, op, col string, ex, merged map[string]any) error {
	src := merged
	if src == nil {
		src = ex
	}
	if col != "pumps" {
		for _, m := range []map[string]any{ex, merged} {
			if p := str(m, "projectId"); m != nil && p != "" && !inScope(u, p) {
				return errors.New("This project is not one of the sites assigned to you.")
			}
		}
	}
	if op == "delete" && col == "assets" && str(ex, "kind") == "accom" && !isAdmin(u) { // 9.86.4
		return errors.New("Only the administrator can delete premises.")
	}
	if op != "delete" {
		if err := fleetValid(col, merged); err != nil {
			return err
		}
	}
	switch col {
	case "assets", "pumps":
		return need(u, "fleet_edit")
	case "fuel":
		return need(u, "fuel", "fleet_edit")
	default:
		return need(u, "fleet_pay")
	}
}

// Site rights (9.30.1): the administrator decides, for each site role, who may issue fuel slips,
// mark them filled, record tank fuel, change entries, keep vehicles, add pumps and pay
// (Fuel → Site rights; config main.fleetRights = {right: [roles]}). Roles: pm, dpm, store, se.
var fleetRightDefaults = map[string][]string{
	"slip": {"pm", "dpm", "store", "se"}, "fill": {"pm", "dpm", "store", "se"}, "tank": {"pm", "dpm", "store", "se"},
	"edit": {"pm", "dpm"}, "assets": {"pm", "dpm"}, "pump": {"pm", "dpm"}, "pay": {"pm", "dpm"},
}
var fleetRightNames = map[string]string{"slip": "issue fuel slips", "fill": "mark fuel slips filled", "tank": "record fuel into or out of the site tank",
	"edit": "change or delete fuel entries", "assets": "keep vehicles and infrastructure", "pump": "add fuel pumps", "pay": "enter payments and bills"}

func siteRoleKey(u *User) string {
	if u.SiteHead || u.SiteRole == "pm" {
		return "pm"
	}
	switch u.SiteRole {
	case "dpm", "store":
		return u.SiteRole
	}
	return "se"
}

func fleetRight(u *User, right string) bool {
	if right == "assets" && siteRoleKey(u) == "pm" { // 9.66.0: the project manager always adds vehicles and infrastructure
		return true
	}
	roles := fleetRightDefaults[right]
	if cfg := docData("config", "main"); cfg != nil {
		if fr, ok := cfg["fleetRights"].(map[string]any); ok {
			if l, ok := fr[right].([]any); ok {
				roles = nil
				for _, x := range l {
					if s, ok := x.(string); ok {
						roles = append(roles, s)
					}
				}
			}
		}
	}
	k := siteRoleKey(u)
	for _, r := range roles {
		if r == k {
			return true
		}
	}
	return false
}

func fleetDeny(right string) error {
	return errors.New("You do not have the right to " + fleetRightNames[right] + ". The administrator gives it under Fuel → Site rights.")
}

func onlyPatch(patch map[string]any, keys ...string) bool {
	if len(patch) == 0 {
		return false
	}
	for k := range patch {
		ok := false
		for _, x := range keys {
			if k == x {
				ok = true
			}
		}
		if !ok {
			return false
		}
	}
	return true
}

// which right a fuel write needs
func fuelRight(op string, ex, patch, merged map[string]any) string {
	if op == "delete" {
		return "edit"
	}
	if ex == nil {
		if str(merged, "kind") == "slip" {
			return "slip"
		}
		return "tank"
	}
	if op == "update" {
		if onlyPatch(patch, "sentBy", "sentAt") || (str(patch, "status") == "cancelled" && onlyPatch(patch, "status", "cancelledAt")) {
			return "slip"
		}
		if str(ex, "kind") == "slip" && str(ex, "status") == "issued" && str(patch, "status") == "filled" &&
			onlyPatch(patch, "status", "date", "litres", "rate", "amount", "meter", "billNo", "filledAt", "filledBy") {
			return "fill"
		}
	}
	return "edit"
}

// fleetSiteCheck: site users, their own site only.
func fleetSiteCheck(u *User, op, col string, ex, patch, merged map[string]any) (map[string]any, error) {
	if col == "pumps" {
		if !fleetRight(u, "pump") {
			return nil, fleetDeny("pump")
		}
		if op != "set" || ex != nil {
			return nil, errors.New("A fuel pump can be changed at HQ only.")
		}
		merged["projectIds"] = []any{u.ProjectID}
	} else {
		if (ex != nil && str(ex, "projectId") != u.ProjectID) || (merged != nil && str(merged, "projectId") != u.ProjectID) {
			return nil, errors.New("You can only keep records of your own site.")
		}
		if op == "delete" && col == "assets" && str(ex, "kind") == "accom" {
			return nil, errors.New("Only the administrator can delete premises.")
		}
		right := "pay"
		switch col {
		case "assets":
			right = "assets"
		case "fuel":
			right = fuelRight(op, ex, patch, merged)
		}
		if !fleetRight(u, right) {
			return nil, fleetDeny(right)
		}
	}
	if op == "delete" {
		return merged, nil
	}
	if err := fleetValid(col, merged); err != nil {
		return nil, err
	}
	if ex == nil {
		merged["by"], merged["byName"] = u.ID, u.Name
	}
	return merged, nil
}

// the fuel slip goes to the pump's own email address(es) only
func hFleetMail(w http.ResponseWriter, r *http.Request, u *User) {
	var req struct {
		Pump, Subject, HTML, Text string
	}
	if !readJSON(w, r, &req, 2<<20) {
		return
	}
	mu.Lock()
	pd := st.Cols["pumps"][req.Pump]
	c := st.SMTP
	var ok bool
	var to []string
	if pd != nil && !pd.Deleted && pd.Data != nil {
		ok, _ = fleetVisible(u, "pumps", pd)
		for _, e := range strings.FieldsFunc(str(pd.Data, "email"), func(r rune) bool { return r == ',' || r == ';' || r == ' ' }) {
			if strings.Contains(e, "@") && !strings.ContainsAny(e, "\r\n<>") {
				to = append(to, e)
			}
		}
	}
	mu.Unlock()
	if (u.Role == "hq" && !isAdmin(u) && !canAny(u, "fuel", "fleet_edit", "fleet_pay")) || (u.Role != "hq" && !fleetRight(u, "slip")) {
		fail(w, 403, "You do not have the right to send fuel slips.")
		return
	}
	if !ok {
		fail(w, 404, "Fuel pump not found.")
		return
	}
	if len(to) == 0 {
		fail(w, 400, "This pump has no email address. Add it under Fuel → Pumps.")
		return
	}
	if err := sendMail(c, to, clip(req.Subject, 200), req.HTML, req.Text); err != nil {
		fail(w, 502, err.Error())
		return
	}
	log.Printf("Fuel mail sent to %s by %s: %s", strings.Join(to, ", "), u.Username, clean(req.Subject))
	writeJSON(w, 200, map[string]any{"ok": true, "to": to})
}

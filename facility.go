package main

import (
	"errors"
	"fmt"
	"strings"
)

// Site facilities (9.57.0): Mess management and Guest hotels, switched on per site by the administrator
// (project.mess / project.hotel = {on, users}). The people named there — any login, at the site or HQ —
// run it; the site's project manager can too. Records carry projectId.
//   mess:  kind item (mess list: monthly / daily), demand (MD/…), buy (MP/…), count (month-end stock)
//   hotel: kind hotel (with rates per night), stay (HS/… guest slip), pay (payment to a hotel)

func init() {
	collections["mess"] = true
	collections["hotel"] = true
}

func facOn(pid, fac string) (map[string]any, bool) {
	p := docData("projects", pid)
	if p == nil {
		return nil, false
	}
	f, _ := p[fac].(map[string]any)
	return f, f != nil && f["on"] == true
}

// facUser: may this login run the facility at this site?
func facUser(u *User, pid, fac string) bool {
	if isAdmin(u) && (pid == "hq" || docData("projects", pid) != nil) {
		return true // the administrator runs the mess and guest hotels anywhere, switched on or not
	}
	f, on := facOn(pid, fac)
	if !on {
		return false
	}
	if isAdmin(u) {
		return true
	}
	if u.Role == "site" && u.ProjectID == pid && expPM(u) {
		return true
	}
	for _, x := range anyList(f["users"]) {
		if s, _ := x.(string); s == u.ID {
			return true
		}
	}
	return false
}

func facVisible(u *User, col string, d *Doc) (bool, bool) {
	if col != "mess" && col != "hotel" {
		return false, false
	}
	if d.Deleted || d.Data == nil {
		return true, true
	}
	pid := facBase(str(d.Data, "projectId"))
	if facUser(u, pid, col) {
		return true, true
	}
	if u.Role == "hq" && canAny(u, "site_accounts", "reports") && inScope(u, pid) {
		return true, true
	}
	return false, true
}

func facCheck(u *User, op, col string, ex, merged map[string]any) error {
	pid := str(merged, "projectId")
	if merged == nil && ex != nil {
		pid = str(ex, "projectId")
	}
	if ex != nil && str(ex, "projectId") != pid {
		return errors.New("A record cannot move to another site.")
	}
	full := pid
	pid = facBase(pid)
	if strings.Count(full, "#") > 1 || len(full) > 120 {
		return errors.New("Unknown mess.")
	}
	if _, on := facOn(pid, col); !on && !(isAdmin(u) && (pid == "hq" || docData("projects", pid) != nil)) {
		return errors.New(map[string]string{"mess": "Mess management", "hotel": "Guest hotels"}[col] + " is not switched on for this site.")
	}
	if !facUser(u, pid, col) {
		return errors.New("You have not been given " + map[string]string{"mess": "the mess", "hotel": "guest hotels"}[col] + " at this site.")
	}
	// 9.76.0: a saved bill, initial stock entry or vendor is changed or removed by the administrator only
	if ex != nil && !isAdmin(u) {
		switch str(ex, "kind") {
		case "buy", "kopen", "vendor":
			return errors.New("Only the administrator can change or remove a saved bill, initial stock entry or vendor.")
		}
	}
	if ex != nil && !isAdmin(u) && str(ex, "kind") == "kuse" {
		if fmt.Sprint(ex["auth"]) != fmt.Sprint(merged["auth"]) || str(merged, "status") == "rejected" {
			return errors.New("Only the administrator authenticates mess consumption.")
		}
		if ex["auth"] != nil || str(ex, "status") == "rejected" {
			return errors.New("This consumption is already checked by the administrator.")
		}
	}
	if op == "delete" {
		k := str(ex, "kind")
		if isAdmin(u) || k == "hotel" || k == "draft" || k == "util" || (k == "demand" && str(ex, "status") == "raised") {
			return nil
		}
		return errors.New("Cancel it instead; it stays in the record.")
	}
	k := str(merged, "kind")
	valid := map[string][]string{"mess": {"item", "demand", "buy", "count", "draft", "kopen", "kuse", "util", "lpg", "vendor", "messdef"}, "hotel": {"hotel", "stay", "pay"}}[col]
	ok := false
	for _, v := range valid {
		ok = ok || v == k
	}
	if !ok {
		return errors.New("Unknown entry.")
	}
	if k == "item" || k == "hotel" || k == "util" || k == "vendor" || k == "messdef" {
		if strings.TrimSpace(str(merged, "name")) == "" {
			return errors.New("Enter the name.")
		}
		return nil
	}
	if !dateRe.MatchString(str(merged, "date")) {
		return errors.New("Enter the date.")
	}
	switch k {
	case "buy", "pay":
		if a, ok := merged["amount"].(float64); !ok || a <= 0 || a > 1e8 {
			return errors.New("Enter the amount.")
		}
	case "kopen", "kuse": // 9.75.0 kitchen store: initial stock and use
		ls := subList(merged, "lines")
		if len(ls) == 0 || len(ls) > 500 {
			return errors.New("Add the items.")
		}
		for _, l := range ls {
			if strings.TrimSpace(str(l, "name")) == "" {
				return errors.New("Every line needs the item.")
			}
			if q, ok := l["qty"].(float64); !ok || q < 0 || q > 1e7 {
				return errors.New("Enter the quantity of " + str(l, "name") + ".")
			}
		}
	case "lpg":
		if n, ok := merged["n"].(float64); !ok || n <= 0 || n > 1000 {
			return errors.New("Enter the number of cylinders.")
		}
	case "stay":
		if strings.TrimSpace(str(merged, "guest")) == "" || str(merged, "hotelId") == "" {
			return errors.New("Enter the guest and choose the hotel.")
		}
	}
	return nil
}

// facBase: 9.81.0 — a site can run several messes; their records carry "<site>#<mess id>" and every
// right follows the site.
func facBase(pid string) string {
	if i := strings.IndexByte(pid, '#'); i >= 0 {
		return pid[:i]
	}
	return pid
}

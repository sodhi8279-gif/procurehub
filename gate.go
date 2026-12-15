package main

import (
	"errors"
	"fmt"
	"strings"
)

// Gate register at headquarters (9.49.0). The gate keeper records every vehicle / consignment
// coming in (inward, GI/26-27/0001) and going out (outward, GO/26-27/0001): party, vehicle,
// driver, document (challan / invoice / DC), items and quantities, returnable or not.
// HQ right "gate". The store marks an inward entry as taken into store; a returnable outward
// entry is closed when the material comes back.

func init() {
	collections["gate"] = true
	permLabels["gate"] = "record inward and outward entries at the HQ gate"
}

// gateHqCheck: who may write gate entries and what they hold.
func gateHqCheck(u *User, op string, ex, patch, merged map[string]any) error {
	if op == "delete" {
		if isAdmin(u) {
			return nil
		}
		return errors.New("A gate entry is not deleted; mark it cancelled with a reason instead.")
	}
	if !isAdmin(u) {
		if ex == nil {
			if err := need(u, "gate"); err != nil {
				return err
			}
			if gs := userGates(u); len(gs) > 0 && !containsStr(gs, str(merged, "gate")) {
				return errors.New("You record entries only at " + gateNamesOf(gs) + ".")
			}
		} else if !can(u, "gate") {
			// the store only acknowledges an entry (taken into store / returned)
			for k := range patch {
				switch k {
				case "storeAt", "storeBy", "storeByName", "storeRef", "storeNote", "returnedAt", "returnedBy", "returnedByName", "returnRef":
				default:
					return errNoPerm("gate")
				}
			}
			if err := need(u, "store"); err != nil {
				return err
			}
		}
	}
	if ex != nil && !isAdmin(u) {
		if _, ok := patch["extraDocs"]; ok {
			return errors.New("Only the administrator can add documents to a saved gate entry.")
		}
		if _, ok := patch["edits"]; ok {
			return errors.New("Only the administrator can correct a saved gate entry.")
		}
	}
	if ex != nil && !isAdmin(u) { // 9.63.0: only the administrator moves an entry to another site
		for _, k := range []string{"gate", "toProjectId", "moves"} {
			if v, ok := patch[k]; ok && fmt.Sprint(v) != fmt.Sprint(ex[k]) {
				return errors.New("Only the administrator can move a gate entry to another site.")
			}
		}
	}
	if ex != nil && str(ex, "status") == "cancelled" && str(merged, "status") == "cancelled" && len(patch) > 0 {
		docsOnly := isAdmin(u) // 9.70.0: the administrator adds documents to any entry, cancelled too
		for k := range patch {
			docsOnly = docsOnly && (k == "extraDocs" || k == "at" || k == "lines" || k == "date" || k == "time" || k == "edits") // 9.71.0: and corrects date, time and quantities
		}
		if _, onlyAt := patch["at"]; !docsOnly && (!onlyAt || len(patch) > 1) {
			return errors.New("This gate entry was cancelled.")
		}
	}
	return gateValid(merged)
}

func gateValid(m map[string]any) error {
	if m == nil {
		return nil
	}
	if d := str(m, "dir"); d != "in" && d != "out" {
		return errors.New("Choose inward or outward.")
	}
	if strings.TrimSpace(str(m, "gate")) == "" {
		return errors.New("Choose the gate.")
	}
	if str(m, "date") == "" {
		return errors.New("Enter the date.")
	}
	if strings.TrimSpace(str(m, "party")) == "" {
		return errors.New("Enter from whom the material came / to whom it goes.")
	}
	ls := subList(m, "lines")
	if len(ls) == 0 {
		return errors.New("Add at least one item.")
	}
	if len(ls) > 300 {
		return errors.New("Too many items in one entry.")
	}
	for _, l := range ls {
		if strings.TrimSpace(str(l, "desc")) == "" {
			return errors.New("Every item needs a name.")
		}
		if q, ok := l["qty"].(float64); !ok || q <= 0 || q > 1e9 {
			return errors.New("Enter the quantity of " + str(l, "desc") + ".")
		}
	}
	if s := str(m, "status"); s != "" && s != "cancelled" {
		return errors.New("Unknown status.")
	}
	return nil
}

// userGates: the gates a gate executive records at (empty = any)
func userGates(u *User) []string {
	if u == nil || u.Access == nil {
		return nil
	}
	return u.Access.Gates
}

func containsStr(xs []string, s string) bool {
	for _, x := range xs {
		if strings.EqualFold(x, s) {
			return true
		}
	}
	return false
}

// cleanGates keeps the gates of a gate executive: trimmed, unique, at most 10, only with the "gate" right
func cleanGates(gs, perms []string) []string {
	if !containsStr(perms, "gate") {
		return nil
	}
	var out []string
	for _, g := range gs {
		g = clip(strings.TrimSpace(g), 40)
		if g != "" && !containsStr(out, g) && len(out) < 10 {
			out = append(out, g)
		}
	}
	return out
}

// gateVisible: a gate executive limited to some sites still sees every site's name, and at the HQ
// gate the store challans to all sites (what goes out of the HQ gate) (9.49.2)
func gateVisible(u *User, col string, d *Doc) (bool, bool) {
	if !can(u, "gate") {
		return false, false
	}
	switch col {
	case "projects":
		return true, true
	case "dispatches":
		gs := userGates(u)
		if (len(gs) == 0 || containsStr(gs, "HQ")) && str(d.Data, "type") == "store" {
			return true, true
		}
	}
	return false, false
}

// gateNames: "HQ, RGS LALRU FACTORY" for the gate ids of a gate executive
func gateNamesOf(gs []string) string {
	var out []string
	for _, g := range gs {
		if p := docData("projects", g); p != nil {
			g = firstNonEmpty(str(p, "name"), str(p, "code"), g)
		}
		out = append(out, g)
	}
	return strings.Join(out, ", ")
}

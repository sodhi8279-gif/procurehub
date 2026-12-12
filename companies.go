package main

import "strings"

// Companies a purchase order can be issued from (9.48.0). The main company is the one in
// Settings → Company & branding (id "main"); others are kept in config.companies.
// Each extra company has its own PO number series: PO-<code>/<FY>/0001.

func companyDoc(id string) map[string]any {
	if id == "" || id == "main" {
		return nil
	}
	cfg := docData("config", "main")
	for _, c := range subList(cfg, "companies") {
		if str(c, "id") == id && c["deleted"] != true {
			return c
		}
	}
	return nil
}

// companyName: the name printed for a PO's company ("" id = the main company)
func companyName(id string) string {
	if c := companyDoc(id); c != nil {
		return str(c, "name")
	}
	return firstNonEmpty(str(docData("config", "main"), "company"), "RGS")
}

// poPrefix: the number series of POs issued from the company
func poPrefix(id string) string {
	if c := companyDoc(id); c != nil {
		if code := strings.ToUpper(strings.TrimSpace(str(c, "code"))); code != "" && prefixRe.MatchString(code) {
			return "PO-" + code
		}
	}
	return "PO"
}

package main

import "errors"

// A store shared by more than one project (9.22.0).
// A store of one project (the host) can be shared with other projects (store.sharedWith).
// Material is received and kept there in common, as stock of the host. Issues are booked
// project-wise: a gate pass to a contractor / head, a return from a head, and a consumption
// report say which project they are for (forProjectId), and use that project's heads. The
// other project sees the issues booked to it.

// the projects a store of pid is shared with
func storeShares(pid, sid string) []string {
	out := []string{}
	if s := listItem(projectDoc(pid)["stores"], sid); s != nil {
		for _, v := range anyList(s["sharedWith"]) {
			if p, ok := v.(string); ok && p != pid && projectDoc(p) != nil {
				out = append(out, p)
			}
		}
	}
	return out
}

// the project an issue from store sid of pid is booked to: pid itself, or one it is shared with
func issueFor(nd map[string]any, pid, sid string) (string, error) {
	fp := str(nd, "forProjectId")
	if fp == "" || fp == pid {
		delete(nd, "forProjectId")
		delete(nd, "forProjectName")
		return pid, nil
	}
	for _, p := range storeShares(pid, sid) {
		if p == fp {
			nd["forProjectName"] = str(projectDoc(fp), "code") + " · " + str(projectDoc(fp), "name")
			return fp, nil
		}
	}
	return "", errors.New("This store is not shared with that project.")
}

// the project whose head an issue is booked to
func headProject(d map[string]any) string {
	if p := str(d, "forProjectId"); p != "" {
		return p
	}
	return str(d, "projectId")
}

// a site project manager keeps his stores, but which projects share them is set at HQ
func keepShares(ex, merged map[string]any) {
	old := map[string]any{}
	for _, x := range anyList(ex["stores"]) {
		if m, ok := x.(map[string]any); ok && m["sharedWith"] != nil {
			old[str(m, "id")] = m["sharedWith"]
		}
	}
	for _, x := range anyList(merged["stores"]) {
		if m, ok := x.(map[string]any); ok {
			if v, ok := old[str(m, "id")]; ok {
				m["sharedWith"] = v
			} else {
				delete(m, "sharedWith")
			}
		}
	}
}

// a consumption report of pid booked to a project one of its stores is shared with
func consFor(nd map[string]any, pid string) error {
	fp := str(nd, "forProjectId")
	if fp == "" || fp == pid {
		delete(nd, "forProjectId")
		delete(nd, "forProjectName")
		return nil
	}
	for _, x := range anyList(projectDoc(pid)["stores"]) {
		if m, ok := x.(map[string]any); ok {
			for _, p := range storeShares(pid, str(m, "id")) {
				if p == fp {
					nd["forProjectName"] = str(projectDoc(fp), "code") + " · " + str(projectDoc(fp), "name")
					return nil
				}
			}
		}
	}
	return errors.New("No store of this site is shared with that project.")
}

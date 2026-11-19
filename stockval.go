package main

import "errors"

// Value of stock already lying in a store (9.15.0).
// One "stockvals" document per entry: the store (projectId, "" = HQ store), the item and
// the value per unit. The latest entry for a store and item values its whole balance;
// a rate of 0 goes back to the automatic value (latest PO rate or existing-stock rate).
func stockValCheck(d map[string]any) error {
	if str(d, "itemKey") == "" {
		return errors.New("Choose the item.")
	}
	r, ok := d["rate"].(float64)
	if !ok || r < 0 || r > 1e10 {
		return errors.New("Enter the value per unit as a number (0 or more).")
	}
	return nil
}

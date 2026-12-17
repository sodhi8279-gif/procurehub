/* ProcureHub — going back to an earlier version.
   The server keeps the program of the running version and of the 5 most recent
   other versions (in the data folder, "versions"). Settings → Software update lists
   them; an administrator can switch to any of them. It goes through the same safe
   steps as an update: backup, test-start on a copy of the data, restart. The data
   is kept. */

// what each version brought, so one can see what going back removes
const VERSION_NOTES={
  '9.69.0':'Settings: every section folds — only its heading line (title, note and main button) shows until clicked; Open all / Close all; each computer remembers which sections were left open',
  '9.68.0':'Merge items: Find items → tick two or more items that are the same (NIPPLE, Nipples, GI Nipple …) → Merge items into one → choose or correct the name to keep; the others are changed into it in every demand, quotation, PO, receipt, challan, stock and consumption, so their stock adds up under one name',
  '9.67.1':'Oxblood look: the page title bar is solid oxblood with a sun line, so "Headquarters · Dashboard" stays readable when cards scroll under it',
  '9.67.0':'New look Oxblood · oat · sun (60 / 30 / 10), now the default: oxblood room and sidebar, oat cards and tables, sun for the chosen menu item, main buttons and badges. The other looks stay on the look button',
  '9.66.1':'Fits the window: the stock register (site stock, HQ store) is compact — smaller buttons, pictures and spacing — so all columns show without scrolling; people cards in Settings are compact, with name, role and rights across the card and the buttons in a row below',
  '9.66.0':'Project manager: Set up your site on his home page — add existing store items (many / from Excel), vehicles, infrastructure, opening fuel; he always keeps vehicles & infrastructure. Expenses: opening balance — the first time, each imprest holder says whether he already has an advance or money is due to him (negative); the expense controller confirms it',
  '9.65.0':'Company assets: one page with everything the company has — material in the HQ store and every site / factory store, infrastructure and vehicles — shown all at once with quantity and store; narrows as you type (item, size, category, store, site, number); filter by kind or place; download',
  '9.64.0':'Cash purchases: goods go into stock at once — and when the gate takes them in against the cash purchase, into the store of that gate (factory, HQ or site); the approver only reviews afterwards: Approve (closes it, no Final step) or Ask for explanation, which the purchaser answers with Give explanation',
  '9.63.0':'Gate register: the administrator moves an inward or outward entry to another site (Change site in the entry): the gate it belongs to, and for an outward entry the site it goes to; same number, the move and reason noted on it',
  '9.62.0':'Only what a person is assigned to: Expense register / Cash expenses only for people ticked Holds an imprest (a PM who already has entries keeps his); Cash purchases menu only for people who may make cash purchases, and each sees only his own (approvers and reports see all); Can enter for lists only people assigned an imprest',
  '9.61.0':'Download the server database as a JSON file: Settings → Backup & data safety → Download JSON (also on the backup download page); restorable with Restore from backup',
  '9.60.0':'Administrator assigns expenses to any person — HQ or any site, imprest ticked or not — from Cash expenses (Person list grouped HQ / site by site) or Accounts → Expenses → a person → Add expense for him; he can also send money to any person',
  '9.59.0':'View as: the administrator opens any HQ or site login read-only from Logins or Settings (Back to my login); opening fuel in the site tank; administrator can add infrastructure (and all site work) while previewing a site; HQ person can hold the imprest for HQ, the factory or any site, shown in every Can enter for list',
  '9.58.0':'Cash expenses for anyone holding an imprest (person, not only the PM); enter expenses for others (Can enter for); HQ Expense controller verifies expenses and forwards money requisitions (MRQ) to HQ approval, then the accountant sends the money; view-only login that sees everything and changes nothing',
  '9.57.3':'Messages: delete a message from your own list (bin on each note), or Delete done / Delete all; others keep their copies. Infrastructure: one drop-down — the category (IT, Office furniture, Machinery, Containers, Generators …)',
  '9.57.2':'Mess and Guest hotels always in the administrator\'s menu (Site facilities): he runs them at HQ and at any site, switched on or not; Site facilities now only decides who else runs them',
  '9.57.1':'Site preview: the administrator now sees a site\'s Expense register (under Fuel) when previewing its screens',
  '9.57.0':'Mess and Guest hotels, switched on site by site (Projects → Site facilities) for any person named: mess demands, bought & received, daily items, month-end count and a monthly vendor list from what was used; hotels with rates per night, guest slips, check-out and each hotel\'s account. Advances now go Accountant → approval → payment. Infrastructure categories set by the administrator; vehicles shown with type and number; cash purchases can be paid from site expenses or by HQ; stock uploaded from an Excel file',
  '9.56.0':'Advance requests: the project manager asks HQ for money (amount, needed by, purpose, break-up by head); it goes to the Accountant, who processes and pays it (added to the site ledger) or rejects it with a reason. Site stock: Add stock at a site for the administrator, counted at once',
  '9.55.0':'Site expense register: the project manager enters daily expenses (head, amount, paid to, what for, optional bill photo) and confirms money from HQ; new HQ post Accountant sends money to PMs, verifies / queries / rejects expenses and sees each site\'s ledger and cash in hand (cash purchases at the site included)',
  '9.54.0':'New default look — Clay (claymorphism): soft pastel clay slabs that look moulded, pressed-in inputs and selections, puffy periwinkle main buttons, pastel KPI tiles, Cambria throughout; printed documents stay white. The look button cycles Clay / Spatial / Classic light / Classic dark / Classic as device',
  '9.53.0':'New look — Spatial: frosted-glass panels over a softly lit deep background, DM Sans and Plus Jakarta Sans, one luminous lavender-to-sky primary action; printed POs and slips stay white. The look button at the top switches Spatial / Classic light / Classic dark / Classic as device',
  '9.52.0':'Gate items from the item list: each gate line can be chosen from the item list with its drop-downs, or set up as a new item (category, unit, sizes, varieties) with Did you mean for similar names; Add to store at the gate needs listed items; items added at the gate wait in Tidy item names to be checked, completed or converted',
  '9.51.0':'Site GSTIN: Projects → Site GSTINs assigns the GSTIN of every site; POs delivered directly to a site are billed to its GSTIN (place of supply = site state), with CGST + SGST or IGST worked out from the vendor state; a PO to several sites lists each site\'s GSTIN',
  '9.50.1':'Gate inward entry now lists, for the chosen gate, purchase orders, emergency purchases, direct orders with rates on bill and cash purchases (last 30 days); choosing one fills in the vendor and items. At a site gate the vendor deliveries to that site are shown',
  '9.50.0':'Special gate keeper (right: Gate pass for material not in stock): on an outward gate pass, material lying in the store but never entered in stock is added to the store (OS/…) and sent out at once — to a site (DC from HQ, STI from a site, received under Receive material) or outside from a site',
  '9.49.2':'Gate executive: his gates are HQ and the sites ticked under Sites this person can see (HQ now listed there); entries numbered per gate (GI-HQ/…, GI-RGS001/…). The administrator has the Gate register of all sites and HQ, with a gate filter',
  '9.49.1':'Gate executive (was Gate keeper): choose the gate(s) — HQ, Factory, Warehouse or your own — in the person\'s profile; he records and sees only those gates, numbered per gate (GI-FAC/…). The Gate register is no longer in the administrator\'s menu',
  '9.49.0':'Gate keeper post at HQ: Gate register for inward (GI/…) and outward (GO/…) entries — against a PO or a store challan or free, with vehicle, driver, document, items, photos; returnable gate passes; gate slips; the store sees what is waiting at the gate',
  '9.48.2':'Notifications (bell): tick a message to mark it as seen and remove it, or Mark all as seen; it comes back only if it changes. Show again brings back the seen ones. Kept per login, on every device',
  '9.48.1':'Infrastructure: Type is now a drop-down, with IT, Containers and Sheds / Camps added (Other lets you type a new type)',
  '9.48.0':'Companies: add another company (e.g. RG Industries) in Settings; choose the company while issuing a PO — its name, GSTIN, logo and own PO number series (PO-RGI/…) on the PO; Company accounts and the vendor page keep each company\'s purchases apart',
  '9.47.0':'Purchase orders: Add remarks — printed on the PO above the terms, and sent with the email / print',
  '9.46.8':'Convert on a site\'s stock: change the item only at that site (its stock, receipts, issues, consumption, demands) or everywhere',
  '9.46.7':'Similar items and Find items name the store (HQ store or the site) holding each item and the quantity there',
  '9.46.6':'Similar item names: when the common name is a catalogue item (e.g. Pipe) its drop-downs (material, class, ends, IS code, size) come up by themselves, filled from the specification; fixed a screen error when a box changed while the screen was redrawn',
  '9.46.5':'Similar item names: a catalogue item picked for the common name shows all its choices (material, class, ends, IS code, size …) as in a demand, filled from the ticked items; they write the specification',
  '9.46.4':'Similar item names: tick the items that are really the same and give them one common name — typed, taken from one of them, or picked from the item catalogue (with its size); the rest of the group stays for its own name',
  '9.46.3':'Tidy item names is always reachable: Masters → Tidy item names (with the number of groups) and a button on Find items',
  '9.46.2':'Typing in rate, quantity and other boxes no longer drops the cursor after each key',
  '9.46.1':'Rates from the bill: choose the unit on the bill (Kg, MT …) and the billed quantity — the rate per ordered unit is worked out (e.g. 2500 Kg @ ₹7.04 = ₹352 per Bag) and the bill is kept on the PO',
  '9.46.0':'Demand page is approval only — how to buy (quotations & PO, one dealer, cash, emergency, shift from a store, already bought) is decided in the site cart; item list shows similar item names (same type, material, size) and converts them into one name; Tidy item names page; Club demands folded away',
  '9.45.2':'Store availability and similar items show the site name instead of the site code',
  '9.45.1':'Speed: stock figures rebuilt only when the data changes (not on every screen refresh), item categories remembered, similar-item search indexed, Demand inbox stock chips cached; the daily full backup with photos is made at night and written straight to disk',
  '9.45.0':'Store availability also finds similar items — same item type, material and size (25 mm = 1\"), ignoring class, ends, IS, make; Use this changes the demand item to the one in stock so it can be shifted or issued',
  '9.44.0':'Data backup page: HQ users given Download data backup (and the administrator) download a full backup (data + photos + Excel) any time; daily automatic full backup; backups now include the user logins so a new server can be restored complete; reminder when no copy was taken for 7 days',
  '9.43.2':'Reopening, holding, rejecting or approving a demand item afresh drops its old cash / emergency decision (unless a purchase was made against it); Cancel cash — choose another way on the demand item and in the site cart',
  '9.43.1':'Site cart shows every demand item of the site: items held in another cart appear under In another cart with Bring here; a failed update of the site cart is retried; a second site cart of the same site is closed',
  '9.43.0':'Infrastructure: Needs fuel? Yes / No (with the fuel it uses); fuel slips and site-tank issues list vehicles and the machines that need fuel, in groups',
  '9.42.0':'Cash purchases: the material counts in stock (or consumption, for what is used at once) as soon as it is entered — the person entering it chooses Stored / Consumed per item; approvals book the expenditure only; the demand item shows bought at once',
  '9.41.0':'Print and Excel of a purchase cart: every item with its demand, dates, quantity, received and status, grouped by status',
  '9.40.0':'Site carts show every item of the site with its status — awaiting approval, to decide, quotations, cash / emergency, ordered, on the way — until it is received in the site store; grouped By status',
  '9.39.0':'Site carts: one standing purchase cart per site with all its demands combined; tick items or a whole type and buy by quotations & PO, one dealer, cash, emergency, or enter the bill of what is already purchased; edit / delete items there; ordered items drop off',
  '9.38.0':'Club demands of a site: make one demand the running demand — every new demand of the site is added into it by itself (after pre-check); merge older demands by hand; items already ordered, delivered or rejected stay on their own demand and drop out of view on the running demand',
  '9.37.0':'Direct order without rates (rate as per bill): the rate and GST are entered from the dealer\'s bill when the material is received at the HQ store or at site (or later by HQ on the PO); the PO, vendor ledger and stock values update by themselves',
  '9.36.0':'Purchase carts two ways: Site-wise (one site, pick items by type such as DI fittings from all its demands) and Item-wise (the same items from many sites in one order, each delivered to its demand site); Add items to a cart; Order to one dealer from a cart',
  '9.35.0':'Direct order to a dealer at agreed / last rates from the procurement queue (agreed rates kept on the vendor page); cash purchases: Non-GST bill and Cash / Credit',
  '9.34.1':'Demand item: choose Already bought in cash (link the cash purchase) or Buy it in cash now (approve for cash and go to the cash purchase). The administrator can pre-check demands too',
  '9.34.0':'Demand item already bought in cash: mark it on the demand line (choose the cash purchase) or link it from the cash purchase; it leaves the procurement queue, the rest of a part quantity stays on the demand',
  '9.33.1':'Fuel slip for other vehicles / machines (an employee\'s personal vehicle used for official work, outside equipment): vehicle or equipment, who uses it and the reason for issue',
  '9.33.0':'Demands: each line shows its availability in the HQ store and every other site (free stock) from the moment it is raised; HQ can approve and shift it from another store or issue it from the HQ store instead of buying',
  '9.32.8':'General manager post: oversees the projects put in his charge with rights ticked when his login is made; his dashboard opens with My sites (what is waiting at each site)',
  '9.32.7':'Editing or deleting an item shows where it is in stock (HQ store, each site, with contractors); an item in stock cannot be deleted — club it into another item or correct it instead',
  '9.32.6':'Fold-out sections (e.g. Site users on the Users page) stay open until you close them — the page refreshing no longer closes them',
  '9.32.5':'Stock amendments at site: an approved or rejected amendment has a × to remove it once seen, and Clear all seen removes them all',
  '9.32.4':'Infrastructure, vehicles and fuel at HQ: one line per site (totals, owned, hired, fuel, rent); click a site for its full detail. Dashboard shows only amendments still waiting',
  '9.32.3':'Site stock item ledger: received, issued and balance date by date including gate passes to contractors, totals, and a contractor-wise table (received, returned, consumed, with him); Excel',
  '9.32.2':'Vehicles: name, designation and mobile no. of the person using the vehicle (pick from logins or type), shown in the list, Excel and fuel slips',
  '9.32.1':'Contractor ledger: every issue, return and consumption of a contractor in date order with rate, amount and running balance; totals issued, returned, consumed and lying with him; print and Excel',
  '9.32.0':'Live help: the administrator sees a user\'s screen live (after the user allows), points, sends notes and — with View & guide — clicks and types on it to teach the software',
  '9.31.0':'Contractor consumption: report where the material issued to a contractor was used; it goes into the consumption statement, the PM authenticates it, and the contractor window shows issued, returned, consumed and balance',
  '9.30.2':'Item choices: every value entered in the catalogue always shows in the drop-downs (the usual ones for the chosen material first); no variety is hidden any more',
  '9.30.1':'Fuel → Site rights: the administrator decides which site roles (PM, deputy PM, storekeeper, site engineer) may issue fuel slips, mark them filled, record tank fuel, change entries, keep vehicles, add pumps and pay',
  '9.30.0':'Plant & fleet: Infrastructure and Vehicles at every site (owned or hired, date of hire, monthly rent, papers), Fuel (daily register, fuel slips sent to pumps by email / WhatsApp, site tank), fuel pumps, pump and rent payments, ledgers and monthly bills',
  '9.29.3':'Emergency purchase: item choices now show for items added from the standard library too',
  '9.29.2':'Emergency purchase: an item with types / grade / class / IS / sizes shows its drop-downs under the line, and the choices write the specification',
  '9.29.1':'Emergency purchase: New vendor button next to the vendor list — add the vendor there and it is chosen for the purchase',
  '9.29.0':'Convert on HQ store and site stock rows (administrator): club an item into a group item, change category, or change the unit with conversion (1 Nos = 6 Mtr) — quantities and rates converted everywhere',
  '9.28.2':'Price check shows the basic price, GST % and amount, and the price with GST',
  '9.28.1':'Price check shows the last 5 prices at each site — no dates to choose',
  '9.28.0':'Price check: type an item and see the rates it was bought at for each site — last, lowest, highest, average — from POs and cash purchases, with dates and Excel download',
  '9.27.0':'Discount % on each line of quotations, emergency and cash purchases (net rate used everywhere; shown on the PO); NEFT, RTGS, UPI, cheque with UTR / cheque no. on cash and emergency purchases',
  '9.26.0':'Delete a demand completely (right: Delete demands completely): with a reason, at any stage before dispatch, even after RFQ or PO; also taken out of RFQs, POs, carts and unsent dispatches',
  '9.25.0':'One user ID for a project manager of several sites: HQ ticks the sites he also manages; he picks the site under My sites',
  '9.24.0':'Whole interface in Cambria at the same sizes and styles; left menu in bold',
  '9.23.0':'Messages: choose the subject colour, the message colour and the size of the sticky note (also as your usual settings)',
  '9.22.1':'Sticky notes 50% larger',
  '9.22.0':'Shared store: a store of one project can be used by other projects; receiving and stock stay common, gate passes, returns and consumption are booked project-wise to that project\'s heads',
  '9.21.0':'Project coordinator post for several sites; optional Deputy project manager at site; a project manager of several sites gets a separate linked login for each site',
  '9.20.0':'Several charges for one person: link his HQ and site logins on the Logins page; he switches between them from My charges in the menu without signing out',
  '9.19.1':'Logins page: create, edit and delete logins there (standard username suggested); project managers can also ask for a new login, made on approval with a temporary password',
  '9.19.0':'Logins page: all logins site-wise with name, designation and password status, Excel, standard usernames (RGS-006-1); project managers send the names of their site logins for approval',
  '9.18.1':'Messages: type a name, project or designation to choose people; a person in charge of several projects is chosen for the exact project, shown on his note; notes in Cambria bold italic',
  '9.18.0':'Messages: send notes to a person, several people, a site, all HQ or everyone, with attachments; they appear on screen as sticky notes until Done',
  '9.17.0':'Site stock register: choose From and To dates for a stock statement of the period (opening, received, issued, other out, closing), with Excel',
  '9.16.3':'One-item Excel template: a sheet with more than one size column (Size (mm), Size (inch)) is accepted; the first is the size, the others are choices',
  '9.16.2':'Find items → Edit → Club with an existing item: drop-downs for the item\'s type, material, IS code and size write the specification',
  '9.16.1':'Find items → Edit shows the item\'s types and other choices, with a button to edit them, sizes and the Excel template',
  '9.16.0':'One item with types and sizes from Excel: download a template for a single item, fill one row per type with its sizes and choices, upload to create or update the item',
  '9.15.0':'Stock value: value per unit for stock already in the HQ store or a site (amount = value × quantity available); existing stock warns when a line has no value',
  '9.14.0':'Direct-to-site POs with every delivery received (some short) leave Open and show in Closed as Delivered short',
  '9.13.0':'PO list shows dispatch status: not dispatched (days since PO) or dispatched with vehicle; Vendor dispatched for HQ store POs',
  '9.12.0':'GST amount and total incl. GST against each item: emergency purchase, quotations, cash purchase and the printed PO',
  '9.11.0':'Emergency purchase against a demand: PO quantity more or less than the demand, or in another unit; option of no balance',
  '9.10.0':'Stock amendment: Project manager corrects a wrong item, type / size or unit (and quantity); admin or approver approves',
  '9.9.0':'More units (RFT, Ft, Sqft, Cft, Brass, Coil, Quintal…) and your own units in Settings',
  '9.8.0':'POs show the site; Material in transit tab; HQ inward items picked from the catalogue with drop-downs',
  '9.7.0':'Cash purchase: approver, final approver or admin can correct it and approve',
  '9.6.0':'Cash purchase: freight before tax, other expenses after tax, round off; save as draft',
  '9.5.1':'Cash bill: new item with size and type drop-downs, like Item catalogue',
  '9.5.0':'Cash bill: add a new vendor or a new item inside the bill',
  '9.4.0':'Size as drop-down; standard drop-downs for existing items (Wire, etc.); item Excel template upload',
  '9.3.3':'Site stock amendment: PM sends actual quantity, admin approves',
  '9.3.2':'Site PM amends or cancels challans, gate passes, consumption and stock entries; HQ approves and it applies',
  '9.3.1':'Keeps the last versions; go back to any of them from Settings',
  '9.3.0':'Purchase carts: combine demands by site, chosen demands or same item; queue By site / Same item',
  '9.2.4':'Fittings: Type lists only fittings, materials in their own Material list',
  '9.2.3':'Item size / specification shown bigger and bold',
  '9.2.2':'Item catalogue shows every category, also empty ones',
  '9.2.1':'Change item uses the same selection as Add to demand',
  '9.2.0':'Industrial categories (IndustryBuying list)',
  '9.1.0':'Drop-down selection Material / Class / Size / IS; one standard category, merge categories',
  '9.0.0':'Standard Indian items with researched varieties and sizes',
  '8.9.0':'Merge a whole category into one item with selectable varieties',
  '8.8.2':'Common size list in category conversion',
  '8.8.1':'More category keywords',
  '8.8.0':'Items with varieties (Type, Class, IS code…) and conversion of existing items',
  '8.7.1':'Restore a cancelled demand',
  '8.7.0':'Demand items bought in cash / emergency; split a comparative item between vendors'};

function verListLoad(force){if(ui.verLoading||(ui.verList&&!force)) return;ui.verLoading=true;
  fetch('/api/update/versions',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{ui.verList=j||{versions:[
  {v:'9.75.2',d:'17 Dec 2026',t:'Daily items with quantity, rate and amount',n:['Daily items now come from every bill — items on the Daily list (milk, bread, vegetables …) count even when entered as an ordinary bill, not only through Today’s daily items.','Mess → Daily items: for the month, each item with days bought, total quantity, average rate, last rate and amount; then day by day with bill, quantity, rate, GST and amount, and a total for each day.','The Daily items card on top shows the real amount spent on daily items this month.']},
  {v:'9.75.1',d:'17 Dec 2026',t:'Kitchen bills shown again on the Kitchen store tab',n:['The list of bills under the kitchen store came back — now all bills (newest first, 20 at a time, Show more), with GST and the bill photo. Nothing was deleted in 9.75.0; the bills were always under Mess → Purchases.']},
  {v:'9.75.0',d:'17 Dec 2026',t:'Full mess management: kitchen store ledger and utilities',n:['Kitchen store lists every item one by one: Initial + Bought − Used = In store, with last price and stock value. Search as you type; filters for in store, finished, on a list, not on a list.','Initial stock: enter what is in the kitchen once. Every bill adds its items by itself; a new item on a bill appears on its own. Daily-list items (milk, vegetables …) count as used the day they are bought.','Record use for many items at once: for each item type either the quantity used or the quantity left over. Count what is left does the same for all items. Each item has a history of every movement; a use entry can be cancelled.','Tick items to use them together, make a procurement list (raises a mess demand) or put new items on a supply list.','Utilities tab: register of LPG, utensils, appliances and furniture with quantity, not usable, condition; LPG log (full cylinders received, cylinder connected) shows full, in use, empty and how many days a cylinder lasts.']},
  {v:'9.74.0',d:'17 Dec 2026',t:'Mess: GST on bills, price list, last price on demands',n:['Mess bills have GST % on every line (0, 5, 12, 18, 28). Rate is before GST; the bill shows taxable value, GST and total.','New Price list tab: every item on the daily, weekly, monthly and emergency lists with GST, agreed price, last price paid (date, shop), the price before that and the change %. Excel and Print.','Set an agreed price and GST on any item (edit the item).','A new demand shows the last price beside each item and keeps it; a bill fills in the last rate and GST, and warns in red when the rate is higher than last time.']},
  {v:'9.73.1',d:'16 Dec 2026',t:'Gate entries ticked “in store” before 9.73 — put them in stock',n:['Before 9.73 the “Taken into store” button only ticked the gate entry; the material never reached the store’s stock.','Such entries now show “Marked in store — not in stock”, and the Gate register lists them at the top with Add to store stock. Check the store first; if the material was already entered another way, do not add it again.','Each entry can be added only once; the old tick and its note are kept on the entry.']},
  {v:'9.73.0',d:'16 Dec 2026',t:'Mess supply lists and draft bills · gate entries go straight to the store',n:['Mess → Supply lists: separate Daily, Weekly, Monthly and Emergency lists, each with items, units and usual quantity (emergency: keep at least). Print, WhatsApp or raise any list as a demand in one step; emergency items below their level are shown red.','While feeding a mess bill, typing a few letters lists matching items with their unit (your lists, earlier bills and a standard grocery list); picking one fills the unit.','Save draft keeps a half-fed bill; Bills in draft shows it to continue later. Submit & send to kitchen store finishes it. New Kitchen store tab shows what is in stock.','Gate → store: an inward gate entry now waits in the store (HQ store page, At the gate — to receive, and an alert). The storekeeper presses Receive into store and the material is in stock — a GRN at HQ (against the PO when the entry is against one), or the factory / site store.','From the HQ store, the storekeeper (or anyone with the store right) uses Issue for use to take material out for consumption; the list is on the Sent to sites tab. At a site or factory store, Report consumption does it.']},
  {v:'9.72.0',d:'15 Dec 2026',t:'Quantity for infrastructure',n:['Infrastructure items now have Quantity and Unit (e.g. 20 Nos plastic chairs, 4 Nos containers) — enter it once instead of one record per piece.','The list shows × 20 Nos beside the item; By category totals the quantity at each site; Company assets and the Excel download carry it.','Items entered earlier count as 1 until you edit them.']},
  {v:'9.71.0',d:'15 Dec 2026',t:'Admin corrects date and quantity on a gate entry',n:['On any saved gate entry — even one taken into store or cancelled — the administrator has Edit qty / date: change the date, time and the quantity of each item, with a reason.','The entry lists every correction (old → new, reason, who, when). This corrects the gate register only; store stock comes from the GRN / store challan.','Other users cannot correct a saved entry.']},
  {v:'9.70.0',d:'15 Dec 2026',t:'Admin adds documents to a gate entry',n:['On any saved gate entry — inward or outward, open, taken in or even cancelled — the administrator now has an Add documents button.','Pick the document (tax invoice, e-way bill, weighment slip, challan, LR, test certificate, photo …), give its number and date, attach photos or PDFs and a note.','The entry shows a Documents added later list with who added each one and when. Nothing already on the entry changes; other users cannot add documents to a saved entry.']},]};ui.verLoading=false;render()}).catch(()=>{ui.verLoading=false})}
function verCard(){if(!isAdm()) return '';verListLoad();const j=ui.verList;const vs=(j&&j.versions)||[];const others=vs.filter(v=>!v.current);
  const when=ms=>ms?fd(msDate(ms)):'';
  return `<section class="card" id="kept-versions"><div class="card-h"><h2>${icon('clock')} Go back to an earlier version</h2><span class="sub">The running version and up to ${(j&&j.keep)||5} earlier versions are kept on the server</span></div>
  <div class="card-b"><p class="small">If something in a new version is not wanted, switch back to the version you used before. As with an update, ProcureHub first makes a <b>full backup</b>, then <b>test-starts</b> that version on a copy of your data (if it cannot open the data, nothing is changed), then restarts. <b>Your data is kept</b>: what was entered in the newer version stays, and features the older version does not have come back when you install the newer version again.</p>
  ${!j?'<p class="muted small">Loading…</p>':vs.length?`<div class="tw"><table class="t"><thead><tr><th>Version</th><th>What it brought</th><th>Used here</th><th></th></tr></thead><tbody>${vs.map(v=>`<tr${v.current?' class="sel"':''}><td class="nowrap"><b class="mono">${esc(v.version)}</b>${v.current?' <span class="chip green">Running now</span>':v.newer?' <span class="chip violet">Newer</span>':''}</td>
    <td class="small">${esc(VERSION_NOTES[v.version]||'')}</td><td class="small nowrap">${v.firstRun?'from '+when(v.firstRun):''}${v.lastRun&&!v.current?`<small class="muted block">last ${when(v.lastRun)}</small>`:''}</td>
    <td>${v.current?'':`<button class="btn sm ${v.newer?'primary':''}" data-act="verSwitch" data-v="${esc(v.version)}">${v.newer?'Switch to this version':'Go back to this version'}</button>`}</td></tr>`).join('')}</tbody></table></div>
    ${others.length?'':'<p class="small muted">No earlier version is kept yet. From now on, each version you install keeps the one before it here.</p>'}`:'<p class="small muted">No versions kept yet.</p>'}
  <div class="row" style="margin-top:8px"><label class="btn sm" for="f-verkeep">${icon('ul')} Add a version from its zip…</label><input type="file" id="f-verkeep" accept=".zip,.exe,application/zip,application/octet-stream" hidden data-act-change="verKeep"><span class="small muted">Stores an older (or newer) RGS-ProcureHub zip in this list without installing it.</span></div>
  <p class="small muted">Only the last ${(j&&j.keep)||5} earlier versions are kept; older copies are removed by themselves. To go further back, upload that version's zip above. Versions before 9.3.1 do not have this list: after going back to one of them, return by uploading the newer zip.</p></div></section>`}
{const prev=updCard;updCard=function(){return prev()+verCard()}}

A.verSwitch=d=>{const v=d.v;const j=ui.verList||{};const x=(j.versions||[]).find(y=>y.version===v);if(!x) return;const back=!x.newer;
  // what is given up: the notes of the versions between
  const lost=Object.keys(VERSION_NOTES).filter(k=>back?versionLess(v,k)&&!versionLess(ui.version||j.current,k):false);
  confirmBox({title:(back?'Go back to version ':'Switch to version ')+v,yes:back?'Go back to '+v:'Switch to '+v,danger:back,
    body:`<p>ProcureHub ${esc(ui.version||j.current||'')} is replaced by <b>${esc(v)}</b>. A full backup is made first and your data is kept. Everyone is disconnected for about half a minute.</p>
      ${lost.length?`<p class="small">These changes will not be there until you install the newer version again:</p><ul class="small">${lost.map(k=>`<li><b>${esc(k)}</b> — ${esc(VERSION_NOTES[k])}</li>`).join('')}</ul>`:''}`,
    note:'Why (kept in the activity log)',notePh:'e.g. New cart screen not needed yet',
    onYes:async m=>{closeModal();ui.upd={stage:'install',from:ui.version,to:v};openModal({type:'updating'});
      try{const r=await fetch('/api/update/switch',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:v,reason:String(m.noteVal||'').trim()})});const res=await r.json().catch(()=>null);
        if(!r.ok||!res||!res.ok){ui.upd={stage:'error',msg:(res&&res.error)||'The version could not be switched.'};render();return}
        ui.upd={stage:'restart',from:res.from,to:res.version,t0:Date.now()};render();updWait(res.version)}
      catch(e){ui.upd={stage:'error',msg:'The server could not be reached. Try again.'};render()}}})};
// compare a.b.c versions
function versionLess(a,b){const pa=String(a).split('.').map(Number),pb=String(b).split('.').map(Number);for(let i=0;i<3;i++){if((pa[i]||0)!==(pb[i]||0)) return (pa[i]||0)<(pb[i]||0)}return false}
CH.verKeep=async el=>{const f=el.files&&el.files[0];el.value='';if(!f) return;toast('Storing '+f.name+'…');
  try{const r=await fetch('/api/update/keep',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream'},body:f});const j=await r.json().catch(()=>null);
    if(!r.ok||!j||!j.ok) return toast((j&&j.error)||'The version could not be stored.','err');
    toast(j.kept?'Version '+j.version+' is now kept and can be switched to.':'Version '+j.version+' is older than the '+((ui.verList&&ui.verList.keep)||5)+' kept versions, so it was not kept.',j.kept?'':'err');verListLoad(true)}
  catch(e){toast('The upload was interrupted. Try again.','err')}};
Object.assign(ACT_PERM,{verSwitch:'__admin',verKeep:'__admin'});

// Inventory records every list opens with (owner, 25 Nov 2026): holds, a recall, write-offs, transfers, stock counts and movements in every status, so no
// Inventory list starts empty. Plain data in code. applyInventorySeed(out) adds them to the seeded state and keeps the units they hold or reserve
// consistent with the batches (a hold or a write-off in approval holds its units; a picked or dispatched transfer reserves warehouse units).
const D = (day, mon) => `${day} ${mon} 2026`;
export function applyInventorySeed(out) {
  const line = code => out.stock.find(b => b.code === code);
  const hold = (code, n) => { const b = line(code); if (b) b.held = (b.held || 0) + n; };
  const wh = (code, n) => { const w = out.warehouse.find(x => x.code === code); if (w) w.reserved = (w.reserved || 0) + n; };

  // temporary holds: one active, one released, one waiting for disposal
  out.holds = [
    {id: 'HOL-023', product: 'Apples', batch: 'APP-025', location: 'Shelf A-01', qty: 4, reason: 'Bruised skin on the top layer', evidence: 'Photo taken at the shelf', by: 'Layla Haddad', date: D(17, 'Oct'), status: 'active'},
    {id: 'HOL-022', product: 'Eggs', batch: 'EGG-022', location: 'Shelf B-01', qty: 3, reason: 'Cracked shells on the top layer', evidence: 'Checked three packs', by: 'Layla Haddad', date: D(15, 'Oct'), status: 'released', releasedBy: 'Layla Haddad', releasedOn: D(16, 'Oct')},
    {id: 'HOL-021', product: 'Cheddar cheese', batch: 'CHE-031', location: 'Cold room', qty: 2, reason: 'Packaging split open', evidence: 'Wrapping torn on two pieces', by: 'Layla Haddad', date: D(17, 'Oct'), status: 'writeoff'},
    {id: 'HOL-019', product: 'Fresh milk', batch: 'MIL-021', location: 'Cold room', qty: 3, reason: 'Cartons warm to the touch', evidence: 'Temperature probe read 9 degrees', by: 'Layla Haddad', date: D(18, 'Oct'), status: 'active'},
    {id: 'HOL-018', product: 'Eggs', batch: 'EGG-022', location: 'Shelf B-01', qty: 2, reason: 'Broken eggs inside', evidence: 'Opened and checked two packs', by: 'Omar Khaled', date: D(16, 'Oct'), status: 'active'},
    {id: 'HOL-017', product: 'Fresh milk', batch: 'MIL-1019', location: 'Backroom', qty: 6, reason: 'Cartons leaking', evidence: 'Photo of the leaking cartons', by: 'Layla Haddad', date: D(12, 'Oct'), status: 'released', closedAs: 'Returned to the supplier', releasedOn: D(14, 'Oct')},
    {id: 'HOL-015', product: 'Bananas', batch: 'BAN-1001', location: 'Backroom', qty: 8, reason: 'Overripe on delivery', evidence: 'Photo of the crate', by: 'Omar Khaled', date: D(5, 'Oct'), status: 'released', closedAs: 'Released after review', releasedOn: D(6, 'Oct')},
    {id: 'HOL-016', product: 'Fresh yogurt', batch: 'YOG-1001', location: 'Cold room', qty: 10, reason: 'Fermented taste', evidence: 'Tasted by the manager', by: 'Layla Haddad', date: D(8, 'Oct'), status: 'released', closedAs: 'Returned to the supplier', releasedOn: D(10, 'Oct')},
  ];
  hold('APP-025', 4); hold('CHE-031', 2); hold('EGG-022', 2); hold('MIL-021', 3);
  // older ones: three whose units went back to a supplier, one that was thrown away, and one that blocks a whole batch
  const back = (id, product, batch, qty, reason, day, doneOn) => ({id, product, batch, location: 'Backroom', qty, reason, evidence: 'Checked at the shelf', by: 'Layla Haddad', date: D(day, 'Oct'), status: 'released', closedAs: 'Returned to the supplier', releasedOn: D(doneOn, 'Oct')});
  out.holds.push(
    {id: 'HOL-014', product: 'Cheddar cheese', batch: 'CHE-035', location: 'Backroom', qty: 4, reason: 'Waiting for the supplier to check the wrapping', evidence: 'Photo of the four pieces', by: 'Omar Khaled', date: D(16, 'Oct'), status: 'active'},
    {id: 'HOL-013', product: 'Fresh milk', batch: 'MIL-1019', location: 'Backroom', qty: 4, reason: 'Sour smell', evidence: 'One bottle opened and checked', by: 'Layla Haddad', date: D(2, 'Oct'), status: 'writeoff'},
    back('HOL-012', 'White bread', 'BRD-012', 4, 'Mould on the crust', 5, 6),
    back('HOL-011', 'Chocolate', 'CHO-018', 5, 'Wrappers marked', 7, 8),
    {...back('HOL-010', 'Apples', 'APP-010', 3, 'Soft fruit in the crate', 1, 1), date: '13 Sep 2026', releasedOn: '15 Sep 2026'},
  );
  const spare = {product: 'Cheddar cheese', productCode: 'P-007', category: 'Dairy', code: 'CHE-035', onHand: 4, held: 4, location: 'Backroom', iso: '2026-11-20', cost: '2.50',
    expiry: '20 Nov · 33 days', daysLeft: 33, status: 'Healthy', tone: 'success', action: 'Review batch', added: {on: '16 Oct 2026', by: 'Omar Khaled', qty: 4}};
  out.stock.push(spare);
  // the last two packs of an older pasta lot, on offer
  out.stock.push({product: 'Pasta', productCode: 'P-009', category: 'Pantry', code: 'PAS-020', onHand: 2, held: 0, location: 'Backroom', iso: '2026-10-24', cost: '4.60',
    expiry: '24 Oct · 6 days', daysLeft: 6, status: 'Healthy', tone: 'success', action: 'Review batch', added: {on: '9 Oct 2026', by: 'Layla Haddad', qty: 12}});
  // a big long-dated pasta lot: a few packs may be left at the pace pasta sells (the "Some risk" case of the waste forecast)
  out.stock.push({product: 'Pasta', productCode: 'P-009', category: 'Pantry', code: 'PAS-022', onHand: 66, held: 0, location: 'Backroom', iso: '2027-01-31', cost: '4.60',
    expiry: '31 Jan · 105 days', daysLeft: 105, status: 'Healthy', tone: 'success', action: 'Review batch', added: {on: '17 Oct 2026', by: 'Omar Khaled', qty: 66}});

  // write-offs: awaiting approval (from the cheese hold), approved, posted (already there), not approved and cancelled
  out.writeoffs = [
    {id: 'WO-D025', product: 'Cheddar cheese', batch: 'CHE-031', location: 'Cold room', qty: 2, unitCost: 2.5, value: 5, condition: 'Damaged', reason: 'Packaging split open', evidence: 'Wrapping torn on two pieces', requestedBy: 'Layla Haddad', requestedOn: D(18, 'Oct'), status: 'pending', fromHold: 'HOL-021'},
    {id: 'WO-D024', product: 'White bread', batch: 'BRD-014', location: 'Bakery shelf', qty: 8, unitCost: 2.5, value: 20, condition: 'Expired', reason: 'Expired stock', evidence: 'Past the printed date', requestedBy: 'Omar Khaled', requestedOn: D(17, 'Oct'), approvedBy: 'Rana Adel', approvedOn: D(18, 'Oct'), status: 'approved'},
    ...out.writeoffs,
    {id: 'WO-D021', product: 'Oranges', batch: 'ORA-006', location: 'Shelf A-02', qty: 5, unitCost: 2.2, value: 11, condition: 'Damaged', reason: 'Crushed in the crate', evidence: 'Photo of the crate', requestedBy: 'Omar Khaled', requestedOn: D(13, 'Oct'), approvedBy: 'Rana Adel', closedBy: 'Rana Adel', closedAs: 'rejected', closedOn: D(14, 'Oct'), status: 'cancelled'},
    {id: 'WO-D020', product: 'Fresh milk', batch: 'MIL-1019', location: 'Backroom', qty: 1, unitCost: 2.5, value: 2.5, condition: 'Damaged', reason: 'Dented carton', evidence: 'Dent on the side', requestedBy: 'Layla Haddad', requestedOn: D(12, 'Oct'), closedBy: 'Layla Haddad', closedAs: 'cancelled', closedOn: D(12, 'Oct'), status: 'cancelled'},
    {id: 'WO-D019', product: 'Fresh milk', batch: 'MIL-1019', location: 'Backroom', qty: 4, unitCost: 2.5, value: 10, condition: 'Spoiled', reason: 'Sour smell', evidence: 'One bottle opened and checked', requestedBy: 'Layla Haddad', requestedOn: D(2, 'Oct'), approvedBy: 'Rana Adel', postedBy: 'Layla Haddad', postedOn: D(3, 'Oct'), status: 'posted', fromHold: 'HOL-013'},
    {id: 'WO-D018', product: 'Fresh yogurt', batch: 'YOG-1001', location: 'Cold room', qty: 3, unitCost: 2.5, value: 7.5, condition: 'Damaged', reason: 'Cups split in the tray', evidence: 'Photo of the tray', requestedBy: 'Omar Khaled', requestedOn: D(1, 'Oct'), closedBy: 'Rana Adel', closedAs: 'returned', closedOn: D(2, 'Oct'), status: 'cancelled'},
  ];
  hold('BRD-014', 8);
  out.seq.writeoff = 25;

  // a recall being verified, and one that is closed
  out.recalls = [
    {id: 'RCL-023', product: 'Oranges', batch: 'ORA-006', notice: 'Supplier notice SN-4410', reason: 'Possible contamination in the lot', evidence: 'Notice received by email on 16 Oct', by: 'Layla Haddad', date: D(17, 'Oct'), status: 'open',
      tasks: [{location: 'Shelf A-02', expected: 50, blocked: 50, observed: null, status: 'open'}]},
    {id: 'RCL-022', product: 'Chocolate', batch: 'CHO-1005', notice: 'Supplier notice SN-4302', reason: 'Packaging fault on one pallet', evidence: 'Notice received by email on 3 Oct', by: 'Layla Haddad', date: D(3, 'Oct'), status: 'closed', closedAs: 'released', closedBy: 'Layla Haddad', closedOn: D(5, 'Oct'),
      tasks: [{location: 'Backroom', expected: 40, blocked: 40, observed: 40, status: 'verified', by: 'Layla Haddad', on: D(4, 'Oct')}]},
  ];
  hold('ORA-006', 50);

  // transfers from the central warehouse: every stage
  out.transfers = [
    {id: 'TR-015', product: 'Chocolate', productCode: 'P-010', batch: 'CHO-1010', qty: 30, received: 0, reason: 'Shelf is half empty', neededBy: '2026-10-21', requestedBy: 'Omar Khaled', requestedOn: D(18, 'Oct'), status: 'awaiting', receipts: []},
    {id: 'TR-014', product: 'Fresh yogurt', productCode: 'P-001', batch: 'YOG-1023', qty: 24, received: 0, reason: 'Weekend demand', neededBy: '2026-10-20', requestedBy: 'Layla Haddad', requestedOn: D(17, 'Oct'), approvedBy: 'Rana Adel', approvedOn: D(18, 'Oct'), status: 'approved', receipts: []},
    {id: 'TR-013', product: 'Bananas', productCode: 'P-003', batch: 'BAN-1031', qty: 20, received: 0, reason: 'Low stock', neededBy: '2026-10-19', requestedBy: 'Layla Haddad', requestedOn: D(16, 'Oct'), approvedBy: 'Rana Adel', approvedOn: D(17, 'Oct'), status: 'picked', pickedOn: D(18, 'Oct'), receipts: []},
    {id: 'TR-012', product: 'Fresh milk', productCode: 'P-002', batch: 'MIL-1030', qty: 24, received: 0, reason: 'Shelf replenishment', neededBy: '2026-10-18', requestedBy: 'Layla Haddad', requestedOn: D(15, 'Oct'), approvedBy: 'Rana Adel', approvedOn: D(16, 'Oct'), status: 'transit', pickedOn: D(17, 'Oct'), dispatchedBy: 'Youssef Samir', dispatchedOn: D(17, 'Oct'), receipts: []},
    ...out.transfers,
    {id: 'TR-009', product: 'Fresh yogurt', productCode: 'P-001', batch: 'YOG-1023', qty: 12, received: 0, reason: 'Not needed any more', neededBy: '2026-10-10', requestedBy: 'Omar Khaled', requestedOn: D(6, 'Oct'), status: 'cancelled', closedOn: D(7, 'Oct'), cancelReason: 'The promotion was cancelled', receipts: []},
    // part of a delivery arrived and the rest was reported missing: a second person decides the loss
    {id: 'TR-007', product: 'Chocolate', productCode: 'P-010', batch: 'CHO-1010', qty: 12, received: 9, reason: 'Weekend demand', neededBy: '2026-10-17', requestedBy: 'Omar Khaled', requestedOn: D(12, 'Oct'), approvedBy: 'Rana Adel', approvedOn: D(13, 'Oct'), status: 'transit', pickedOn: D(15, 'Oct'), dispatchedBy: 'Youssef Samir', dispatchedOn: D(15, 'Oct'),
      receipts: [{no: 1, qty: 9, by: 'Layla Haddad', on: D(16, 'Oct')}], variance: {qty: 3, reason: 'Missing from the delivery', note: 'The box was short', by: 'Layla Haddad', on: D(16, 'Oct'), status: 'pending'}},
    {id: 'TR-008', product: 'Chocolate', productCode: 'P-010', batch: 'CHO-1010', qty: 150, received: 0, reason: 'Stock up', neededBy: '2026-10-08', requestedBy: 'Omar Khaled', requestedOn: D(5, 'Oct'), status: 'rejected', closedOn: D(6, 'Oct'), closedBy: 'Rana Adel', receipts: []},
  ];
  wh('BAN-1031', 20); wh('MIL-1030', 24); wh('CHO-1010', 3);
  out.seq.transfer = 15;

  // stock counts: counting, ready to review, awaiting approval, cancelled (one is posted already)
  const cl = (b, product, code, location, expected, counted, cost = '2.50') => ({key: `${code}@${location}`, product, code, location, expected, counted, cost});
  out.counts = [
    {id: 'CNT-027', type: 'Cycle count', where: 'Shelf A-01', status: 'open', createdBy: 'Layla Haddad', createdOn: D(18, 'Oct'), lines: [cl(0, 'Bananas', 'BAN-009', 'Shelf A-01', 6, null), cl(0, 'Apples', 'APP-025', 'Shelf A-01', 42, null)]},
    {id: 'CNT-026', type: 'Cycle count', where: 'Cold room', status: 'open', createdBy: 'Layla Haddad', createdOn: D(17, 'Oct'), lines: [cl(0, 'Fresh yogurt', 'YOG-018', 'Cold room', 40, 38), cl(0, 'Fresh milk', 'MIL-021', 'Cold room', 30, 30), cl(0, 'Cheddar cheese', 'CHE-031', 'Cold room', 18, 18)]},
    {id: 'CNT-025', type: 'Cycle count', where: 'Backroom', status: 'approval', createdBy: 'Omar Khaled', createdOn: D(16, 'Oct'), submittedBy: 'Omar Khaled', submittedOn: D(17, 'Oct'), lines: [cl(0, 'Pasta', 'PAS-014', 'Backroom', 60, 57, '4.60'), cl(0, 'Bananas', 'BAN-012', 'Backroom', 36, 36, '1.10')]},
    {id: 'CNT-024', type: 'Cycle count', where: 'Bakery shelf', status: 'cancelled', createdBy: 'Omar Khaled', createdOn: D(15, 'Oct'), cancelReason: 'The bakery shelf was being restocked', closedOn: D(15, 'Oct'), lines: [cl(0, 'White bread', 'BRD-014', 'Bakery shelf', 8, null)]},
    ...out.counts,
    {id: 'CNT-022', type: 'Full count', where: 'Every location', status: 'posted', createdBy: 'Omar Khaled', createdOn: D(1, 'Oct'), submittedBy: 'Omar Khaled', submittedOn: D(1, 'Oct'), postedBy: 'Layla Haddad', postedOn: D(2, 'Oct'),
      lines: [cl(0, 'Pasta', 'PAS-014', 'Backroom', 40, 40, '4.60'), cl(0, 'Eggs', 'EGG-022', 'Shelf B-01', 18, 17, '9.00')]},
  ];
  out.seq.count = 27;

  // stock movements inside the shop
  out.moves = [
    {id: 'MOV-023', product: 'Fresh milk', batch: 'MIL-021', from: 'Receiving bay', to: 'Cold room', qty: 30, when: D(17, 'Oct'), by: 'Layla Haddad', fromAfter: 0, toAfter: 30},
    {id: 'MOV-022', product: 'Apples', batch: 'APP-025', from: 'Backroom', to: 'Shelf A-01', qty: 20, when: D(16, 'Oct'), by: 'Omar Khaled', fromAfter: 22, toAfter: 42},
    {id: 'MOV-021', product: 'Eggs', batch: 'EGG-022', from: 'Backroom', to: 'Shelf B-01', qty: 12, when: D(15, 'Oct'), by: 'Layla Haddad', fromAfter: 10, toAfter: 22},
    {id: 'MOV-020', product: 'White bread', batch: 'BRD-014', from: 'Receiving bay', to: 'Bakery shelf', qty: 20, when: D(14, 'Oct'), by: 'Layla Haddad', fromAfter: 0, toAfter: 20},
    {id: 'MOV-019', product: 'Oranges', batch: 'ORA-006', from: 'Receiving bay', to: 'Shelf A-02', qty: 55, when: D(12, 'Oct'), by: 'Layla Haddad', fromAfter: 0, toAfter: 55},
  ];
  out.seq.move = 23;
  return out;
}

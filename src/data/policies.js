// The sales policies, in the order they are listed (same four as handypad.handyman.vn).
export const POLICIES = Object.freeze([
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'shipping', label: 'Shipping Policy' },
  { id: 'refund', label: 'Cancellation and Refund Policy' },
  { id: 'complaints', label: 'Complaint Handling Policy' },
]);

export const policyHref = id => `./policies${id ? `?policy=${id}` : ''}`;

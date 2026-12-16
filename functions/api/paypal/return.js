import { payments } from "../../_lib/payments.js";

// PayPal sends the customer back here after approving (or cancelling); the order is captured, then the page returns to the shop.
export const onRequestGet = payments.customerReturn("paypal");

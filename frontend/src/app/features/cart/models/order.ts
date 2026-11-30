import { CartItem } from '@core/cart/cart';
import { OrderStatus } from '@shared/utils/order-status';
import { RejectionReason } from '@shared/utils/rejection-reason';

export interface OrderRequest {
  restaurantId: number;
  items: { productId: number; quantity: number }[];
  note: string | null;
}

export interface OrderItem {
  productId: number;
  productName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface Order {
  id: number;
  restaurantId: number;
  restaurantName: string;
  restaurantAddress: string;
  customerName: string;
  customerPhone: string | null;
  note: string | null;
  status: OrderStatus;
  rejectionReason: RejectionReason | null;
  total: number;
  placedAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export function orderRequestOf(
  restaurantId: number,
  items: CartItem[],
  note: string,
): OrderRequest {
  return {
    restaurantId,
    items: items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    note: note.trim() || null,
  };
}

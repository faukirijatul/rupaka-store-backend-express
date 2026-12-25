import type { Types } from 'mongoose';

export type Role = 'user' | 'admin';

export interface IUser {
  name: string;
  email: string;
  password: string;
  role: Role;
  tokenVersion?: number;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IProductImage {
  public_id: string;
  url: string;
}

export interface IProductSize {
  size: string;
  quantity: number;
}

export interface IProduct {
  name: string;
  description: string;
  price: number;
  weight?: number;
  image: IProductImage[];
  category: string;
  subCategory: string;
  sizes: IProductSize[];
  sold: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICartProduct {
  product: Types.ObjectId;
  quantity: number;
  size: string;
}

export interface ICart {
  user: Types.ObjectId;
  products: ICartProduct[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IDeliveryData {
  fullName: string;
  phone: string;
  email: string;
  street?: string;
  city: string;
  state: string;
  zipCode?: string;
  country?: string;
}

export type OrderStatus = 'Unpaid' | 'Placed' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled' | 'Returned';

export type PaymentMethod = 'cod' | 'online';

export interface IOrderProduct {
  product: Types.ObjectId;
  quantity: number;
  size: string;
}

export interface IOrderShipping {
  originId: string;
  destinationId: string;
  destinationLabel?: string;
  courier: string;
  service: string;
  description?: string;
  etd?: string;
  weight: number;
  cost: number;
  trackingNumber?: string;
}

export interface ShippingSelectionInput {
  destinationId: string;
  destinationLabel?: string;
  courier: string;
  service: string;
}

export interface IOrderMidtrans {
  orderCode: string;
  snapToken?: string;
  redirectUrl?: string;
  transactionId?: string;
  transactionStatus?: string;
  paymentType?: string;
}

export interface IOrder {
  user: Types.ObjectId;
  products: IOrderProduct[];
  amount: number;
  deliveryFee: number;
  totalAmount: number;
  status: OrderStatus;
  deliveryData: IDeliveryData;
  shipping?: IOrderShipping;
  midtrans?: IOrderMidtrans;
  paymentMethod: PaymentMethod;
  payment: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Shape of a single item sent by the client when checking out. */
export interface OrderItemInput {
  product: string;
  quantity: number;
  size: string;
}

/** Body accepted by the COD / online order creation endpoints. */
export interface CreateOrderBody {
  paymentMethod: PaymentMethod;
  products: OrderItemInput[];
  amount: number;
  deliveryFee: number;
  totalAmount: number;
  deliveryData: IDeliveryData;
  shipping?: ShippingSelectionInput;
}

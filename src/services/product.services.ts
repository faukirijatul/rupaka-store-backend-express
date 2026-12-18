import type { UploadApiResponse } from "cloudinary";

import Product from "../models/product.model.js";
import { uploadImage, deleteImage } from "../config/cloudinary.js";
import type { IProduct, IProductImage, IProductSize } from "../types/index.js";

const MAX_LIMIT = 100;
const PRODUCT_IMAGE_FOLDER = "rupaka/products";

interface AddProductInput {
  name: string;
  description: string;
  price: number;
  category: string;
  subCategory: string;
  sizes: IProductSize[];
}

export const addProductService = async (body: AddProductInput, files: Express.Multer.File[]) => {
  if (files.length === 0) throw { status: 400, message: "Image is required" };

  let uploadedImages: UploadApiResponse[] = [];
  try {
    uploadedImages = await Promise.all(files.map((file) => uploadImage(file, PRODUCT_IMAGE_FOLDER)));

    const images = uploadedImages.map((upload) => ({
      public_id: upload.public_id,
      url: upload.secure_url,
    }));

    const product = new Product({ ...body, image: images });
    await product.save();
    return product;
  } catch (error) {
    // Rollback Cloudinary uploads jika save gagal
    await Promise.all(uploadedImages.map((image) => deleteImage(image.public_id)));
    throw error;
  }
};

/* ========================= */
/*   Query                    */
/* ========================= */

export const getAllProductsService = async (query: Record<string, unknown>) => {
  const search = (query.search as string) || "";
  const category = query.category;
  const subCategory = query.subCategory;
  const sortBy = (query.sortBy as string) || "createdAt";
  const sortOrder = (query.sortOrder as string) || "desc";
  const page = Math.max(1, parseInt(query.page as string, 10));
  const limit = Math.min(Math.max(1, parseInt(query.limit as string, 10)), MAX_LIMIT);
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  }
  if (category) filter.category = Array.isArray(category) ? { $in: category } : category;
  if (subCategory) filter.subCategory = Array.isArray(subCategory) ? { $in: subCategory } : subCategory;

  const validSortFields = ["price", "sold", "createdAt"];
  const sanitizedSortBy = validSortFields.includes(sortBy) ? sortBy : "createdAt";
  const sort: Record<string, 1 | -1> = { [sanitizedSortBy]: sortOrder === "asc" ? 1 : -1 };

  const products = await Product.find(filter)
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .select({ name: 1, description: 1, price: 1, image: { $slice: 1 }, sold: 1, category: 1, subCategory: 1 });

  const totalProducts = await Product.countDocuments(filter);
  const totalPages = Math.ceil(totalProducts / limit);

  return {
    success: true,
    message: "Get all products successful",
    products,
    pagination: { currentPage: page, totalPages, totalProducts, limit },
  };
};

export const getProductByIdService = async (id: string) => {
  const product = await Product.findById(id);
  if (!product) throw { status: 404, message: "Product not found" };

  const transformedProduct = {
    _id: product._id,
    name: product.name,
    description: product.description,
    price: product.price,
    image: product.image.map((img) => ({ url: img.url })),
    category: product.category,
    subCategory: product.subCategory,
    sizes: product.sizes.map((size) => ({ size: size.size, quantity: size.quantity })),
    sold: product.sold,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
  return transformedProduct;
};

/* ========================= */
/*   Mutasi                   */
/* ========================= */

interface UpdateProductInput {
  name?: string;
  description?: string;
  price?: number;
  category?: string;
  subCategory?: string;
  sizes?: IProductSize[];
  existingImages?: string[];
}

export const updateProductService = async (
  id: string,
  body: UpdateProductInput,
  files: Express.Multer.File[]
) => {
  const product = await Product.findById(id);
  if (!product) throw { status: 404, message: "Product not found" };

  // Upload gambar baru
  const newImageUploads = await Promise.all(files.map((file) => uploadImage(file, PRODUCT_IMAGE_FOLDER)));
  const newImages = newImageUploads.map((upload) => ({
    public_id: upload.public_id,
    url: upload.secure_url,
  }));
  const newImagePublicIds = newImageUploads.map((upload) => upload.public_id);

  // Hapus gambar lama yang tidak dipakai
  const existingImages = body.existingImages ?? [];
  const imagesToDelete = product.image.filter((img) => !existingImages.includes(img.public_id));
  await Promise.all(imagesToDelete.map((img) => deleteImage(img.public_id)));

  // Simpan perubahan
  product.name = body.name || product.name;
  product.description = body.description || product.description;
  product.price = body.price != null ? Number(body.price) : product.price;
  product.category = body.category || product.category;
  product.subCategory = body.subCategory || product.subCategory;
  product.sizes = body.sizes || product.sizes;

  const keptImages = existingImages
    .map((imageId) => product.image.find((img) => img.public_id === imageId))
    .filter((img): img is IProductImage => Boolean(img));

  try {
    product.image = [...keptImages, ...newImages];
    await product.save();
  } catch (error) {
    // Rollback: hapus gambar baru jika save gagal
    await Promise.all(newImagePublicIds.map((publicId) => deleteImage(publicId)));
    throw error;
  }

  const transformedProduct = {
    name: product.name,
    description: product.description,
    price: product.price,
    image: product.image.map((img) => ({ url: img.url })),
    category: product.category,
    subCategory: product.subCategory,
    sizes: product.sizes.map((size) => ({ size: size.size, quantity: size.quantity })),
    sold: product.sold,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
  return transformedProduct;
};

export const deleteProductService = async (id: string) => {
  const product = await Product.findById(id);
  if (!product) throw { status: 404, message: "Product not found" };

  await Promise.all(product.image.map((image) => deleteImage(image.public_id)));
  await product.deleteOne();
  return product;
};

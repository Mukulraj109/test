import { Router } from 'express';
import { authMiddleware } from '@middleware/auth';
import { validateRequest, validateQuery, validateParams } from '@middleware/validation';
import { Product } from '@models/Product';
import Joi from 'joi';

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// Validation schemas
const createProductSchema = Joi.object({
  name: Joi.string().required().min(2).max(200),
  description: Joi.string().required().min(10),
  shortDescription: Joi.string().max(300),
  sku: Joi.string().optional(),
  barcode: Joi.string().optional(),
  category: Joi.string().required(),
  subcategory: Joi.string().optional(),
  brand: Joi.string().optional(),
  price: Joi.number().required().min(0),
  costPrice: Joi.number().min(0),
  compareAtPrice: Joi.number().min(0),
  currency: Joi.string().valid('USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR').default('USD'),
  inventory: Joi.object({
    stock: Joi.number().required().min(0),
    lowStockThreshold: Joi.number().min(0).default(5),
    trackInventory: Joi.boolean().default(true),
    allowBackorders: Joi.boolean().default(false)
  }).required(),
  images: Joi.array().items(Joi.object({
    url: Joi.string().required(),
    thumbnailUrl: Joi.string(),
    altText: Joi.string(),
    sortOrder: Joi.number().default(0),
    isMain: Joi.boolean().default(false)
  })),
  weight: Joi.number().min(0),
  dimensions: Joi.object({
    length: Joi.number().min(0),
    width: Joi.number().min(0),
    height: Joi.number().min(0),
    unit: Joi.string().valid('cm', 'inch').default('cm')
  }),
  tags: Joi.array().items(Joi.string()),
  metaTitle: Joi.string().max(60),
  metaDescription: Joi.string().max(160),
  searchKeywords: Joi.array().items(Joi.string()),
  status: Joi.string().valid('active', 'inactive', 'draft', 'archived').default('draft'),
  visibility: Joi.string().valid('public', 'hidden', 'featured').default('public'),
  cashback: Joi.object({
    percentage: Joi.number().min(0).max(100).default(0),
    maxAmount: Joi.number().min(0),
    isActive: Joi.boolean().default(true)
  }).required()
});

const updateProductSchema = createProductSchema.fork(
  ['name', 'description', 'price', 'inventory'],
  (schema) => schema.optional()
);

const searchProductsSchema = Joi.object({
  query: Joi.string(),
  category: Joi.string(),
  status: Joi.string().valid('active', 'inactive', 'draft', 'archived'),
  visibility: Joi.string().valid('public', 'hidden', 'featured'),
  stockLevel: Joi.string().valid('all', 'in_stock', 'low_stock', 'out_of_stock'),
  sortBy: Joi.string().valid('name', 'price', 'stock', 'created', 'updated').default('created'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  page: Joi.number().min(1).default(1),
  limit: Joi.number().min(1).max(100).default(20)
});

const productIdSchema = Joi.object({
  id: Joi.string().required()
});

// Generate unique SKU
const generateSKU = async (merchantId: string, productName: string): Promise<string> => {
  const prefix = productName.substring(0, 3).toUpperCase();
  const timestamp = Date.now().toString().slice(-6);
  let sku = `${prefix}${timestamp}`;
  
  // Ensure uniqueness
  let counter = 1;
  while (await Product.findOne({ sku })) {
    sku = `${prefix}${timestamp}${counter}`;
    counter++;
  }
  
  return sku;
};

// @route   GET /api/products
// @desc    Get merchant products with search and filtering
// @access  Private
router.get('/', validateQuery(searchProductsSchema), async (req, res) => {
  try {
    const {
      query,
      category,
      status,
      visibility,
      stockLevel,
      sortBy,
      sortOrder,
      page,
      limit
    } = req.query as any;

    // Build search criteria
    const searchCriteria: any = { merchantId: req.merchantId };

    if (category) searchCriteria.category = category;
    if (status) searchCriteria.status = status;
    if (visibility) searchCriteria.visibility = visibility;

    // Text search
    if (query) {
      searchCriteria.$text = { $search: query };
    }

    // Stock level filtering
    if (stockLevel && stockLevel !== 'all') {
      switch (stockLevel) {
        case 'in_stock':
          searchCriteria['inventory.stock'] = { $gt: 0 };
          break;
        case 'low_stock':
          searchCriteria.$expr = {
            $lte: ['$inventory.stock', '$inventory.lowStockThreshold']
          };
          break;
        case 'out_of_stock':
          searchCriteria['inventory.stock'] = 0;
          break;
      }
    }

    // Build sort criteria
    const sortCriteria: any = {};
    switch (sortBy) {
      case 'name':
        sortCriteria.name = sortOrder === 'asc' ? 1 : -1;
        break;
      case 'price':
        sortCriteria.price = sortOrder === 'asc' ? 1 : -1;
        break;
      case 'stock':
        sortCriteria['inventory.stock'] = sortOrder === 'asc' ? 1 : -1;
        break;
      case 'updated':
        sortCriteria.updatedAt = sortOrder === 'asc' ? 1 : -1;
        break;
      case 'created':
      default:
        sortCriteria.createdAt = sortOrder === 'asc' ? 1 : -1;
        break;
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Execute query
    const [products, totalCount] = await Promise.all([
      Product.find(searchCriteria)
        .sort(sortCriteria)
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(searchCriteria)
    ]);

    const totalPages = Math.ceil(totalCount / limit);
    const hasNext = page < totalPages;
    const hasPrevious = page > 1;

    res.json({
      success: true,
      data: {
        products,
        pagination: {
          totalCount,
          page,
          limit,
          totalPages,
          hasNext,
          hasPrevious
        }
      }
    });
  } catch (error: any) {
    console.error('Get products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch products',
      error: error.message
    });
  }
});

// @route   GET /api/products/:id
// @desc    Get single product
// @access  Private
router.get('/:id', validateParams(productIdSchema), async (req, res) => {
  try {
    const product = await Product.findOne({
      _id: req.params.id,
      merchantId: req.merchantId
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      data: { product }
    });
  } catch (error: any) {
    console.error('Get product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product',
      error: error.message
    });
  }
});

// @route   POST /api/products
// @desc    Create new product
// @access  Private
router.post('/', validateRequest(createProductSchema), async (req, res) => {
  try {
    const productData = req.body;
    productData.merchantId = req.merchantId;

    // Generate SKU if not provided
    if (!productData.sku) {
      productData.sku = await generateSKU(req.merchantId!, productData.name);
    } else {
      // Check if SKU already exists
      const existingProduct = await Product.findOne({ sku: productData.sku });
      if (existingProduct) {
        return res.status(400).json({
          success: false,
          message: 'SKU already exists'
        });
      }
    }

    // Ensure only one main image
    if (productData.images && productData.images.length > 0) {
      let hasMainImage = false;
      productData.images.forEach((img: any, index: number) => {
        if (img.isMain && !hasMainImage) {
          hasMainImage = true;
        } else {
          img.isMain = false;
        }
        img.sortOrder = index;
      });
      
      // If no main image set, make first one main
      if (!hasMainImage) {
        productData.images[0].isMain = true;
      }
    }

    const product = new Product(productData);
    await product.save();

    // Send real-time notification
    if (global.io) {
      global.io.to(`merchant-${req.merchantId}`).emit('product_created', {
        productId: product._id,
        productName: product.name
      });
    }

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: { product }
    });
  } catch (error: any) {
    console.error('Create product error:', error);
    
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'SKU already exists'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to create product',
      error: error.message
    });
  }
});

// @route   PUT /api/products/:id
// @desc    Update product
// @access  Private
router.put('/:id', 
  validateParams(productIdSchema),
  validateRequest(updateProductSchema),
  async (req, res) => {
    try {
      const productData = req.body;
      
      // Find product
      const product = await Product.findOne({
        _id: req.params.id,
        merchantId: req.merchantId
      });

      if (!product) {
        return res.status(404).json({
          success: false,
          message: 'Product not found'
        });
      }

      // Check SKU uniqueness if being updated
      if (productData.sku && productData.sku !== product.sku) {
        const existingProduct = await Product.findOne({ sku: productData.sku });
        if (existingProduct) {
          return res.status(400).json({
            success: false,
            message: 'SKU already exists'
          });
        }
      }

      // Handle image updates
      if (productData.images) {
        let hasMainImage = false;
        productData.images.forEach((img: any, index: number) => {
          if (img.isMain && !hasMainImage) {
            hasMainImage = true;
          } else {
            img.isMain = false;
          }
          img.sortOrder = index;
        });
        
        if (!hasMainImage && productData.images.length > 0) {
          productData.images[0].isMain = true;
        }
      }

      // Update product
      Object.assign(product, productData);
      product.updatedAt = new Date();
      await product.save();

      // Send real-time notification
      if (global.io) {
        global.io.to(`merchant-${req.merchantId}`).emit('product_updated', {
          productId: product._id,
          productName: product.name
        });
      }

      res.json({
        success: true,
        message: 'Product updated successfully',
        data: { product }
      });
    } catch (error: any) {
      console.error('Update product error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update product',
        error: error.message
      });
    }
  }
);

// @route   DELETE /api/products/:id
// @desc    Delete product
// @access  Private
router.delete('/:id', validateParams(productIdSchema), async (req, res) => {
  try {
    const product = await Product.findOneAndDelete({
      _id: req.params.id,
      merchantId: req.merchantId
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Send real-time notification
    if (global.io) {
      global.io.to(`merchant-${req.merchantId}`).emit('product_deleted', {
        productId: product._id,
        productName: product.name
      });
    }

    res.json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error: any) {
    console.error('Delete product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete product',
      error: error.message
    });
  }
});

// @route   POST /api/products/bulk
// @desc    Bulk operations on products
// @access  Private
router.post('/bulk', async (req, res) => {
  try {
    const { productIds, action, data } = req.body;

    if (!productIds || !Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Product IDs are required'
      });
    }

    if (!action) {
      return res.status(400).json({
        success: false,
        message: 'Action is required'
      });
    }

    const updateQuery: any = {};
    
    switch (action) {
      case 'activate':
        updateQuery.status = 'active';
        break;
      case 'deactivate':
        updateQuery.status = 'inactive';
        break;
      case 'update_category':
        if (!data?.category) {
          return res.status(400).json({
            success: false,
            message: 'Category is required for category update'
          });
        }
        updateQuery.category = data.category;
        break;
      case 'update_pricing':
        if (!data?.priceAdjustment) {
          return res.status(400).json({
            success: false,
            message: 'Price adjustment data is required'
          });
        }
        // This would need more complex logic for price adjustments
        break;
      default:
        return res.status(400).json({
          success: false,
          message: 'Invalid action'
        });
    }

    if (action !== 'delete') {
      updateQuery.updatedAt = new Date();
    }

    let result;
    if (action === 'delete') {
      result = await Product.deleteMany({
        _id: { $in: productIds },
        merchantId: req.merchantId
      });
    } else {
      result = await Product.updateMany(
        {
          _id: { $in: productIds },
          merchantId: req.merchantId
        },
        { $set: updateQuery }
      );
    }

    res.json({
      success: true,
      message: `Bulk ${action} completed successfully`,
      data: {
        affectedCount: result.modifiedCount || result.deletedCount
      }
    });
  } catch (error: any) {
    console.error('Bulk operation error:', error);
    res.status(500).json({
      success: false,
      message: 'Bulk operation failed',
      error: error.message
    });
  }
});

// @route   GET /api/products/categories
// @desc    Get product categories for this merchant
// @access  Private
router.get('/categories', async (req, res) => {
  try {
    const categories = await Product.distinct('category', { merchantId: req.merchantId });
    
    res.json({
      success: true,
      data: { categories }
    });
  } catch (error: any) {
    console.error('Get categories error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch categories',
      error: error.message
    });
  }
});

export default router;
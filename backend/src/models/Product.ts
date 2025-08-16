import mongoose, { Document, Schema } from 'mongoose';

export interface IProduct extends Document {
  merchantId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  shortDescription?: string;
  sku: string;
  barcode?: string;
  category: string;
  subcategory?: string;
  brand?: string;
  
  // Pricing
  price: number;
  costPrice?: number;
  compareAtPrice?: number;
  currency: string;
  
  // Inventory
  inventory: {
    stock: number;
    lowStockThreshold: number;
    trackInventory: boolean;
    allowBackorders: boolean;
    reservedStock: number;
  };
  
  // Media
  images: Array<{
    url: string;
    thumbnailUrl?: string;
    altText?: string;
    sortOrder: number;
    isMain: boolean;
  }>;
  videos?: Array<{
    url: string;
    thumbnailUrl?: string;
    title?: string;
    duration?: number;
    sortOrder: number;
  }>;
  
  // Physical properties
  weight?: number;
  dimensions?: {
    length: number;
    width: number;
    height: number;
    unit: 'cm' | 'inch';
  };
  
  // SEO & Search
  tags: string[];
  metaTitle?: string;
  metaDescription?: string;
  searchKeywords: string[];
  
  // Status & Visibility
  status: 'active' | 'inactive' | 'draft' | 'archived';
  visibility: 'public' | 'hidden' | 'featured';
  
  // Cashback
  cashback: {
    percentage: number;
    maxAmount?: number;
    isActive: boolean;
  };
  
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>({
  merchantId: {
    type: Schema.Types.ObjectId,
    ref: 'Merchant',
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  shortDescription: {
    type: String,
    trim: true,
    maxlength: 300
  },
  sku: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true
  },
  barcode: {
    type: String,
    trim: true
  },
  category: {
    type: String,
    required: true,
    trim: true
  },
  subcategory: {
    type: String,
    trim: true
  },
  brand: {
    type: String,
    trim: true
  },
  
  // Pricing
  price: {
    type: Number,
    required: true,
    min: 0
  },
  costPrice: {
    type: Number,
    min: 0
  },
  compareAtPrice: {
    type: Number,
    min: 0
  },
  currency: {
    type: String,
    default: 'USD',
    enum: ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR']
  },
  
  // Inventory
  inventory: {
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0
    },
    lowStockThreshold: {
      type: Number,
      default: 5,
      min: 0
    },
    trackInventory: {
      type: Boolean,
      default: true
    },
    allowBackorders: {
      type: Boolean,
      default: false
    },
    reservedStock: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  
  // Media
  images: [{
    url: {
      type: String,
      required: true
    },
    thumbnailUrl: String,
    altText: String,
    sortOrder: {
      type: Number,
      default: 0
    },
    isMain: {
      type: Boolean,
      default: false
    }
  }],
  videos: [{
    url: {
      type: String,
      required: true
    },
    thumbnailUrl: String,
    title: String,
    duration: Number,
    sortOrder: {
      type: Number,
      default: 0
    }
  }],
  
  // Physical properties
  weight: {
    type: Number,
    min: 0
  },
  dimensions: {
    length: {
      type: Number,
      min: 0
    },
    width: {
      type: Number,
      min: 0
    },
    height: {
      type: Number,
      min: 0
    },
    unit: {
      type: String,
      enum: ['cm', 'inch'],
      default: 'cm'
    }
  },
  
  // SEO & Search
  tags: [{
    type: String,
    trim: true
  }],
  metaTitle: {
    type: String,
    trim: true,
    maxlength: 60
  },
  metaDescription: {
    type: String,
    trim: true,
    maxlength: 160
  },
  searchKeywords: [{
    type: String,
    trim: true
  }],
  
  // Status & Visibility
  status: {
    type: String,
    enum: ['active', 'inactive', 'draft', 'archived'],
    default: 'draft'
  },
  visibility: {
    type: String,
    enum: ['public', 'hidden', 'featured'],
    default: 'public'
  },
  
  // Cashback
  cashback: {
    percentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    maxAmount: {
      type: Number,
      min: 0
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  
  publishedAt: Date
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      ret.id = ret._id;
      delete ret._id;
      delete ret.__v;
      return ret;
    }
  }
});

// Indexes
ProductSchema.index({ merchantId: 1 });
ProductSchema.index({ sku: 1 });
ProductSchema.index({ status: 1 });
ProductSchema.index({ category: 1 });
ProductSchema.index({ name: 'text', description: 'text', tags: 'text' });
ProductSchema.index({ 'inventory.stock': 1 });
ProductSchema.index({ price: 1 });
ProductSchema.index({ createdAt: -1 });

// Ensure only one main image per product
ProductSchema.pre('save', function(next) {
  if (this.images && this.images.length > 0) {
    let mainImageCount = 0;
    for (let img of this.images) {
      if (img.isMain) mainImageCount++;
    }
    
    // If no main image or multiple main images, set the first one as main
    if (mainImageCount !== 1) {
      this.images.forEach((img, index) => {
        img.isMain = index === 0;
      });
    }
  }
  next();
});

export const Product = mongoose.model<IProduct>('Product', ProductSchema);
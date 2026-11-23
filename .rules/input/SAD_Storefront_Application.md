# Customer Storefront Web & Mobile App Architecture Design Document

The Customer Storefront architecture provides a high-speed, lightweight, and unified multi-channel shopping experience for residential cluster marketplaces. Designed for rapid market entry and minimal friction, the system targets local buyers across mobile chat platforms and traditional web browsers. By establishing a shared JavaScript codebase, the platform delivers simultaneous deployments to the web via a React Single-Page Application (SPA) and to mobile users via a Zalo Mini App, while decoupling all merchant administration to an independent web system.

## 1\. Architectural Strategy & Design Principles

The technical design prioritizes zero-friction onboarding, minimal client bundle sizes, and maximum code sharing across client platforms. Rather than maintaining separate web and mobile repositories, the frontend ecosystem operates as a unified JavaScript monorepo. This approach guarantees that business rules, API communications, and state management remain synchronized while permitting platform-specific UI bindings.

The monorepo architecture decouples shared core packages from target application runtimes, establishing clear boundaries between presentational layers and shared business state.

- **Target Application Layer**: Contains platform-specific React applications (`apps/buyer-web` for browser environments and `apps/buyer-zalo-app` for Zalo's native container). Zalo app ID: `2694676610710719418` secret key: redacted 2026-11-23 (ADR-003 D8); the backend holds it as `ZALO_MINI_APP_SECRET_KEY` (backend ADR-049 D2).
- **Shared Logic Layer**: Encapsulates state management, caching, and business utilities (`packages/shared-logic`).
- **Shared Infrastructure Layer**: Standardizes HTTP communications and backend REST endpoints (`packages/api-client`).
- **Backend Core Service**: Serves marketplace data through isolated `/api/v1/market/*` endpoints.

### Core Architecture Principles

1.  **Pure JavaScript Standards**: To maintain low barrier-to-entry, fast compilation speeds, and maximum compatibility, the entire codebase is written in standard Modern JavaScript (ES6+). TypeScript overhead and complex type compilation passes are intentionally excluded.
2.  **React SPA with Vite**: The web application utilizes React 18 bundled with Vite, avoiding server-side rendering complexities and heavy Node.js runtime overhead associated with frameworks like Next.js.
3.  **Decoupled Merchant System**: The customer application operates strictly as a consumer of marketplace data. Merchant onboarding, inventory management, fee processing, and shop management are hosted on a separate merchant web application.
4.  **Custom Modular SCSS & Iconography**: User interfaces are styled using structured SCSS modules with custom design tokens, Flexbox/Grid mixins, and Material Design Icons (`@mdi/font`), entirely omitting utility CSS frameworks such as TailwindCSS.
5.  **Direct Customer-to-Merchant Payment**: Payments bypass platform escrow. Transactions complete directly between buyers and sellers using static/dynamic VietQR codes or cash on delivery (COD).

## 2\. Monorepo Structure & Package Specifications

The repository uses npm/yarn workspace management to orchestrate two applications and two shared packages. This structure isolates environment-specific deployment setups while maintaining a single source of truth for business logic.

```
my-buyer-platform/
├── package.json
├── yarn.lock / package-lock.json
├── apps/
│   ├── buyer-web/                 # React.js (Vite) Web SPA for Browsers
│   │   ├── index.html
│   │   ├── vite.config.js
│   │   ├── package.json
│   │   └── src/
│   │       ├── main.jsx
│   │       ├── App.jsx
│   │       ├── pages/             # Cluster, Home, Detail, Cart, Orders
│   │       ├── components/        # Layout, Navigation, Product Cards
│   │       └── styles/            # App SCSS Entry & Page Modules
│   │
│   └── buyer-zalo-app/            # Zalo Mini App for Zalo Ecosystem
│       ├── app.json
│       ├── project.config.json
│       ├── package.json
│       └── src/
│           ├── app.jsx
│           ├── pages/             # Mobile-optimized Views
│           └── styles/            # Zalo-specific Overrides
│
└── packages/
    ├── api-client/                # Pure JS HTTP API Client
    │   ├── package.json
    │   ├── index.js
    │   ├── client.js              # Axios Instance with Headers/Interceptors
    │   └── endpoints/             # Auth, Clusters, Products, Orders
    │       ├── auth.js
    │       ├── clusters.js
    │       ├── products.js
    │       └── orders.js
    │
    └── shared-logic/              # Pure JS Business Rules & State
        ├── package.json
        ├── index.js
        ├── stores/                # Zustand Cart, User, & Cluster Stores
        │   ├── useCartStore.js
        │   ├── useUserStore.js
        │   └── useClusterStore.js
        └── utils/                 # Currency, Time, & Location Formatters
            ├── formatters.js
            └── timeContext.js
```

### Module Responsibilities

The separation of concerns between packages ensures that UI layers remain thin and presentational, delegating data fetching and local state management to shared packages.

|     |     |     |
| --- | --- | --- |
| Package / App | Technology | Key Responsibility |
| `apps/buyer-web` | React 18, Vite, Custom SCSS | Renders desktop and mobile browser web application. Optimized for SEO, social sharing, and direct web URLs. |
| `apps/buyer-zalo-app` | React 18, Zalo Mini App JS SDK | Renders mobile mini app inside Zalo. Utilizes Zalo native navigation, phone number retrieval, and ZNS notifications. |
| `packages/api-client` | JavaScript, Axios | Encapsulates HTTP communication with backend `/api/v1/market/*` REST endpoints. Handles token refreshing and error normalization. |
| `packages/shared-logic` | JavaScript, Zustand, TanStack Query | Provides global reactive state (cart, authentication session, selected cluster) and business calculation helpers. |

## 3\. Core Functional Capabilities & User Journeys

The customer storefront is organized around five streamlined user journeys engineered to eliminate friction in local neighborhood commerce.

1.  **Authentication Step**: Users authenticate seamlessly via Zalo 1-Touch Auth in the Mini App or Google OAuth / SMS OTP in Web Browsers.
2.  **Cluster Selection Step**: Users select their target residential cluster (e.g., Ehome 3, Akari City), persisting the selection in local client state.
3.  **Time-Aware Search Step**: The discovery engine evaluates current time slots (Morning vs Afternoon/Evening) to render contextual product suggestions.
4.  **Direct Merchant Checkout**: Customers place orders specifying exact residential location units (e.g., Block A, Unit 05.12) and select VietQR or Cash COD payment.
5.  **Order Tracking & Alerts**: Customers monitor order lifecycle status updates driven by Zalo ZNS and Web Push notifications.

### 3.1 Fast Authentication & Identity Integration

The system supports frictionless single-touch authentication adapted to the client environment:

- **Zalo Mini App Environment**: Executes one-click sign-in via `zmp-sdk`. Retrieves the user's verified Zalo profile and phone number without requiring manual password entry.
- **Web Browser Environment**: Provides Google OAuth 2.0 sign-in alongside SMS OTP verification via standard REST authentication endpoints.

### 3.2 Residential Cluster Selection

Because the platform operates on localized micro-markets, buyers select their active residential cluster (e.g., *Ehome 3 Cluster*, *Akari City Cluster*, *Vinhomes Central Park Cluster*).

- The selected cluster ID is stored locally in `useClusterStore.js` and included as a query parameter or header (`X-Cluster-ID`) on all subsequent API requests.
- All product feeds, merchant lists, and promotional banners dynamically scope to the chosen cluster.

### 3.3 Contextual & Time-Aware Discovery Engine

Local food and daily service supply fluctuates according to specific times of day. The storefront features a smart discovery engine that automatically adapts the homepage based on current local time:

- **Morning Mode (05:00 - 09:30)**: Prioritizes breakfast items, coffee, fresh bread, and morning grocery vendors.
- **Afternoon/Evening Mode (15:30 - 20:00)**: Highlights afternoon snacks, dinner meals, fresh evening produce, and dessert shops.
- **Contextual Search**: Accepts natural language phrases (e.g., *"tôi đói bụng"*, *"thèm ăn vặt"*) paired with optional execution time filters to suggest immediate local options.

### 3.4 Precise Merchant Detail & Direct Order Checkout

Buyers view merchant listings containing exact residential address details (e.g., *Block A - Unit 05.12*).

- **Delivery Options**: Buyer selects either *In-Cluster Home Delivery* (merchant or local courier delivers to door) or *Self Pick-up at Unit*.
- **Direct VietQR & Cash Payment**: Upon checkout, the system generates a standard VietQR image containing the merchant's bank account number, account holder name, and exact order total amount. The buyer scans the QR code to transfer funds directly to the merchant without platform escrow fees.

### 3.5 Real-time Order Tracking & Notifications

- Orders update through discrete states: `PENDING` -> `MERCHANT_ACCEPTED` -> `DELIVERING` -> `COMPLETED`.
- Notifications dispatch via **Zalo ZNS (Zalo Notification Service)** for Mini App users or **Web Push API** for web browser users.

## 4\. Custom SCSS Architecture & Iconography

The visual presentation relies on pure SCSS Modules and Material Design Icons, eliminating external utility frameworks to maintain complete control over styling efficiency and brand consistency.

### 4.1 SCSS Directory Structure

```
styles/
├── abstract/
│   ├── _variables.scss       # Color palette, font stacks, breakpoints, spacing
│   └── _mixins.scss          # Flexbox, Grid, media queries, truncation mixins
├── base/
│   ├── _reset.scss            # CSS reset & box-sizing
│   └── _typography.scss       # Base typography rules & MDI font setup
├── components/
│   ├── _buttons.module.scss   # Button SCSS module
│   ├── _cards.module.scss     # Product & Merchant card modules
│   └── _qr.module.scss        # VietQR payment modal module
└── main.scss                  # Primary entry stylesheet
```

### 4.2 Core Design Tokens (`_variables.scss`)

The design token configuration defines color variables, responsive screen breakpoints, and component border radii used across SCSS modules.

```scss
// SCSS Variables & Design Tokens
$color-primary: #ff5722;       // Food & Market Accent Orange
$color-primary-hover: #e64a19;
$color-secondary: #2e7d32;     // Fresh Grocery Green
$color-dark: #212121;
$color-muted: #757575;
$color-bg: #f5f5f5;
$color-surface: #ffffff;
$color-border: #e0e0e0;

$font-family-base: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;

$breakpoint-mobile: 480px;
$breakpoint-tablet: 768px;
$breakpoint-desktop: 1024px;

$radius-sm: 4px;
$radius-md: 8px;
$radius-lg: 16px;
```

### 4.3 Responsive Layout Mixins (`_mixins.scss`)

Mixins streamline flexbox alignment, responsive CSS grid generation, and device-specific media query targets.

```scss
@import './variables';

@mixin flex-center($direction: row) {
  display: flex;
  flex-direction: $direction;
  align-items: center;
  justify-content: center;
}

@mixin flex-between($direction: row) {
  display: flex;
  flex-direction: $direction;
  align-items: center;
  justify-content: space-between;
}

@mixin grid-responsive($min-width: 160px, $gap: 12px) {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax($min-width, 1fr));
  gap: $gap;
}

@mixin mobile-only {
  @media (max-width: #{$breakpoint-tablet - 1px}) {
    @content;
  }
}
```

### 4.4 MDI Icon Integration Setup (`main.scss`)

Icons are imported from the `@mdi/font` package and rendered cleanly via standard CSS class names in React JSX components.

```scss
// Import Material Design Icons Font
@import "@mdi/font/css/materialdesignicons.min.css";

// Example Usage in Components:
// <i className="mdi mdi-magnify search-icon"></i>
// <i className="mdi mdi-qrcode-scan qr-icon"></i>
// <i className="mdi mdi-map-marker-radius location-icon"></i>
```

## 5\. State Management & Shared Logic Patterns

Global reactive client state is managed via lightweight Zustand stores in `packages/shared-logic`, ensuring complete parity across Web and Zalo Mini App deployments.

### 5.1 Shopping Cart Store (`useCartStore.js`)

The cart store handles multi-item management and automatically enforces single-merchant ordering rules by clearing stale items if a user adds products from a new merchant.

```javascript
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      merchantId: null,
      
      addItem: (product, merchantId) => {
        const { items, merchantId: currentMerchant } = get();
        
        // Clear cart if ordering from a different merchant
        if (currentMerchant && currentMerchant !== merchantId) {
          set({ items: [{ ...product, quantity: 1 }], merchantId });
          return;
        }
        
        const existingIndex = items.findIndex((i) => i.id === product.id);
        if (existingIndex > -1) {
          const updated = [...items];
          updated[existingIndex].quantity += 1;
          set({ items: updated, merchantId });
        } else {
          set({ items: [...items, { ...product, quantity: 1 }], merchantId });
        }
      },
      
      removeItem: (productId) => {
        const updated = get().items.filter((i) => i.id !== productId);
        set({ 
          items: updated, 
          merchantId: updated.length === 0 ? null : get().merchantId 
        });
      },
      
      clearCart: () => set({ items: [], merchantId: null }),
      
      getTotalAmount: () => {
        return get().items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      }
    }),
    {
      name: 'buyer-cart-storage',
      storage: createJSONStorage(() => localStorage)
    }
  )
);
```

### 5.2 Time Context Helper (`timeContext.js`)

The time context utility evaluates the user's current clock time to assign a contextual market phase used for default category sorting.

```javascript
export function getContextualTimeSlot(date = new Date()) {
  const hours = date.getHours();
  
  if (hours >= 5 && hours < 10) {
    return {
      code: 'MORNING',
      label: 'Morning Breakfast & Coffee',
      icon: 'mdi-coffee-outline',
      defaultCategory: 'breakfast'
    };
  } else if (hours >= 11 && hours < 14) {
    return {
      code: 'LUNCH',
      label: 'Lunch Specials',
      icon: 'mdi-food-fork-drink',
      defaultCategory: 'lunch'
    };
  } else if (hours >= 15 && hours < 20) {
    return {
      code: 'AFTERNOON_EVENING',
      label: 'Afternoon Snacks & Dinner',
      icon: 'mdi-silverware-fork-knife',
      defaultCategory: 'dinner-snacks'
    };
  } else {
    return {
      code: 'NIGHT',
      label: 'Late Night Comfort Food',
      icon: 'mdi-weather-night',
      defaultCategory: 'supper'
    };
  }
}
```

## 6\. API Interface Specification (`/api/v1/market/*`)

The client applications interact with the backend core via a unified JSON REST API.

### 6.1 Get Active Cluster Market Feed

Fetches merchants, active time slot metadata, and featured product listings scoped to the requested residential cluster ID.

- **Endpoint**: `GET /api/v1/market/feed`
- **Headers**: `X-Cluster-ID: ehome-3`
- **Query Parameters**: `timeSlot=AFTERNOON_EVENING&keyword=food`

**Response Payload (**`200 OK`**)**:

```json
{
  "status": "success",
  "data": {
    "cluster": {
      "id": "ehome-3",
      "name": "Ehome 3 Residential Market",
      "activeMerchantsCount": 42
    },
    "currentTimeSlot": "AFTERNOON_EVENING",
    "suggestedCategories": [
      { "id": "cat-snacks", "name": "Afternoon Snacks", "icon": "mdi-food-variant" },
      { "id": "cat-fresh", "name": "Fresh Produce", "icon": "mdi-apple" }
    ],
    "merchants": [
      {
        "id": "merch-102",
        "shopName": "Banh Cong & Snack Sister Ba",
        "location": "Block A1 - Unit 02.14",
        "rating": 4.8,
        "isOperatingToday": true,
        "operatingHours": "15:00 - 21:00",
        "featuredProducts": [
          {
            "id": "prod-501",
            "name": "Crispy Banh Cong (Set of 3)",
            "price": 35000,
            "imageUrl": "assets/products/banh-cong.jpg"
          }
        ]
      }
    ]
  }
}
```

### 6.2 Submit Customer Direct Order

Submits customer checkout items, generating immediate VietQR payload details for direct peer-to-peer bank transfers.

- **Endpoint**: `POST /api/v1/market/orders`

**Request Payload**:

```json
{
  "clusterId": "ehome-3",
  "merchantId": "merch-102",
  "deliveryMethod": "IN_CLUSTER_DELIVERY",
  "deliveryAddress": "Block B2 - Unit 08.05",
  "paymentMethod": "VIETQR",
  "customerNote": "Please call before delivering",
  "items": [
    { "productId": "prod-501", "quantity": 2, "unitPrice": 35000 }
  ]
}
```

**Response Payload (**`201 Created`**)**:

```json
{
  "status": "success",
  "data": {
    "orderId": "ORD-20261122-8819",
    "totalAmount": 70000,
    "paymentMethod": "VIETQR",
    "vietQrDetails": {
      "bankId": "MB",
      "accountNo": "0901234567",
      "accountName": "NGUYEN THI BA",
      "amount": 70000,
      "addInfo": "ORD202611228819",
      "qrDataURL": "assets/qr/sample-vietqr.png"
    },
    "merchantContact": {
      "phone": "0901234567",
      "location": "Block A1 - Unit 02.14"
    }
  }
}
```

## 7\. Performance & Deployment Architecture

To ensure immediate responsiveness on mobile 4G/5G connections across residential areas, deployments utilize asset compression and lightweight bundles.

|     |     |     |     |
| --- | --- | --- | --- |
| Deployment Target | Build Pipeline | Delivery Channel | Performance Target |
| `apps/buyer-web` | Vite Static Bundle (`vite build`) | Vercel Edge / Nginx CDN with Brotli Compression | First Contentful Paint (FCP) < 1.0s |
| `apps/buyer-zalo-app` | ZMP CLI (`zmp deploy`) | Zalo Developer Console Mini App Container | Cold App Start < 1.2s (Bundle Size < 3MB) |

1.  **Vite Build Optimization**: The web application compiles to pure static HTML/JS/CSS artifacts. Code splitting separates core vendor chunks (`react`, `zustand`, `@tanstack/react-query`) from page components.
2.  **Zalo Mini App Bundle Packaging**: Packed using ZMP CLI (`zmp deploy`) into a single compressed bundle under 3MB, guaranteeing instant opening inside the Zalo chat application without installation delays.
3.  **Caching & Asset Delivery**: Static visual assets, product thumbnails, and MDI font files are served via CDN with Brotli compression enabled, achieving a target First Contentful Paint (FCP) of under 1.0 second.

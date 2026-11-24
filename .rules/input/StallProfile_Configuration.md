# Stall Profile & Storefront Capability Configuration Specification

This specification documents the updated architectural requirements, relational database extensions, backend domain DTO contracts, REST API payloads, and frontend rendering rules for **Stall Profile Capabilities and Real Physical Location Media Verification** within the Local Market Cluster platform.

## 1\. Operational Rationale & Architectural Context

Hyper-local residential e-commerce operates under strict spatial and operational boundaries. Unlike traditional macro-ecommerce platforms that rely on national third-party logistics (3PL) networks, residential cluster markets (such as apartment complexes, residential compounds, and local neighborhood clusters) require explicit operational transparency to build trust and eliminate fulfillment friction.

To replace informal social media selling channels (such as Facebook groups and Zalo chat groups), stall profiles must declare three mandatory operational capabilities:

1.  **Intra-Cluster Delivery Enforcement (**`cluster_delivery_only`**)**: Explicitly restricts order delivery scope strictly to the resident cluster boundary (for example, doorstep delivery within Block A, B, and C of the residential compound).
2.  **On-Site & Dine-In Service Capability (**`has_dine_in`**)**: Declares whether the merchant operates a physical seated area (shophouse seating, kiosk tables, or balcony dining) or functions strictly as a takeaway and local delivery kitchen.
3.  **Verified Physical Serving Area Media (**`serving_area_images`**)**: Provides authentic, verified photography of the preparation space, dining area, or storefront location to build buyer confidence and eliminate unverified or fraudulent seller accounts.

## 2\. Database Schema Extension (`V31__stall_capability_and_location_schema.sql`)

The relational schema for the `com.mnd.store.modules.local_market` domain is extended via Flyway database migration script `V31__stall_capability_and_location_schema.sql`. The new column attributes enforce mandatory delivery bounds, dining seating capacity, self-pickup options, and structured JSON arrays for physical location media.

```sql
-- Flyway Database Migration: V31__stall_capability_and_location_schema.sql
-- Module: com.mnd.store.modules.local_market
-- Description: Adds intra-cluster delivery guards, dine-in service capabilities, and physical location media gallery to stall profiles.

ALTER TABLE local_market_stall
    ADD COLUMN cluster_delivery_only BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN delivery_note VARCHAR(255) DEFAULT 'Strictly intra-cluster delivery (doorstep drop-off within apartment blocks)',
    ADD COLUMN has_dine_in BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN dine_in_capacity INT NOT NULL DEFAULT 0,
    ADD COLUMN has_pickup BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN serving_area_images JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Performance index for filtering active stalls by service capabilities within a cluster
CREATE INDEX idx_stall_cluster_capabilities 
    ON local_market_stall (cluster_id, cluster_delivery_only, has_dine_in) 
    WHERE status = 'ACTIVE';

COMMENT ON COLUMN local_market_stall.cluster_delivery_only IS 'Flag enforcing that delivery is restricted exclusively to the assigned cluster boundary';
COMMENT ON COLUMN local_market_stall.has_dine_in IS 'Indicates whether on-site seating or dining is available at the physical stall location';
COMMENT ON COLUMN local_market_stall.serving_area_images IS 'JSON array of verified image URLs showing the physical storefront, kitchen, or seating area';
```

## 3\. Java Domain Entity & DTO Mapping (`modules.local_market`)

The domain model in `com.mnd.store.modules.local_market.model.StallProfile` maps the database attributes to Java 21 record DTOs and JPA entity fields.

### 3.1 Data Dictionary & Attribute Mapping

The table below outlines the backend field definitions, Java types, validation constraints, and operational descriptions for stall service capabilities.

|     |     |     |     |     |
| --- | --- | --- | --- | --- |
| Attribute | Database Type | Java Type | Validation Rules | Description |
| `clusterDeliveryOnly` | `BOOLEAN` | `boolean` | `@NotNull` | Defaults to `true`. Enforces intra-cluster delivery limits. |
| `deliveryNote` | `VARCHAR(255)` | `String` | `@Size(max=255)` | Informational note describing exact delivery boundaries. |
| `hasDineIn` | `BOOLEAN` | `boolean` | `@NotNull` | Indicates presence of physical seating or table service. |
| `dineInCapacity` | `INT` | `int` | `@Min(0)` | Maximum seats available for on-site dining. |
| `hasPickup` | `BOOLEAN` | `boolean` | `@NotNull` | Enables buyer self-pickup at stall location. |
| `servingAreaImages` | `JSONB` | `List<String>` | `@NotNull` | Array of verified image URLs showing physical space. |

### 3.2 Java DTO Definition (`StallCapabilityDTO`)

```java
package com.mnd.store.modules.local_market.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record StallCapabilityDTO(
    @NotNull boolean clusterDeliveryOnly,
    @Size(max = 255) String deliveryNote,
    @NotNull boolean hasDineIn,
    @Min(0) int dineInCapacity,
    @NotNull boolean hasPickup,
    @NotNull List<String> servingAreaImages
) {}
```

## 4\. REST API Endpoint Specification

The public storefront REST API endpoints in `com.mnd.store.modules.local_market` expose service capability flags and media payloads to client applications (`buyer-web` and `buyer-zalo-app`).

### 4.1 Get Stall Details Endpoint (`GET /api/v1/market/stalls/{stallId}`)

- **HTTP Method**: `GET`
- **Endpoint Path**: `/api/v1/market/stalls/{stallId}`
- **Access Control**: Public Storefront (Requires valid `X-Publishable-Key` header)

#### Sample JSON Response Payload (`200 OK`)

```json
{
  "stallId": "stl_e38901af",
  "stallName": "Chị Ba Bún Bò & Cà Phê Ban Mê",
  "clusterId": "cls_ehome3",
  "clusterName": "Chợ Cụm EHome 3",
  "location": {
    "block": "Block A",
    "unitNumber": "A-05.12",
    "exactAddress": "Unit A-05.12, Block A, EHome 3 Apartment Complex",
    "servingAreaImages": [
      "https://cdn.example.com/stalls/stl_e38901af/front_view.jpg",
      "https://cdn.example.com/stalls/stl_e38901af/dining_space.jpg",
      "https://cdn.example.com/stalls/stl_e38901af/kitchen_prep.jpg"
    ]
  },
  "serviceCapabilities": {
    "clusterDeliveryOnly": true,
    "deliveryNote": "Doorstep delivery restricted strictly to EHome 3 resident blocks",
    "hasDineIn": true,
    "dineInCapacity": 8,
    "hasPickup": true
  },
  "merchantContact": {
    "zaloUserId": "zalo_usr_8839201",
    "phoneProvenance": "zalo_mini_app"
  }
}
```

## 5\. Client Frontend Integration Rules (`buyer-web` & `buyer-zalo-app`)

Both the React Web Storefront (`buyer-web`) and the Zalo Mini App (`buyer-zalo-app`) must render the service capability badges and location media gallery in accordance with the following component standards:

1.  **Delivery Boundary Badge**: When `clusterDeliveryOnly` is `true`, render a visual badge using Material Design Icons (`mdi-map-marker-radius`) declaring *"Intra-Cluster Delivery Only"*.
2.  **Dine-In Indicator**:
    - When `hasDineIn` is `true`: Render badge `mdi-storefront-outline` with text *"On-Site Dining Available (Capacity: X seats)"*.
    - When `hasDineIn` is `false`: Render badge `mdi-bag-carry-on` *"Takeaway & Local Delivery Only"*.
3.  **Physical Serving Area Carousel**: Render an interactive image carousel under the stall detail header displaying `serving_area_images`. Tapping an image triggers a full-screen image viewer for buyer verification.
# VietQR Direct Payment & Deeplink Integration Technical Specification

This technical specification details the integration requirements, parameter schemas, mobile deep-linking protocols, banking app capability matrix, and client-side fallback mechanisms for processing un-escrowed peer-to-merchant payments via the VietQR standard across the customer web storefront (`buyer-web`) and Zalo Mini App (`buyer-zalo-app`).

## 1\. System Architecture Overview & Module Integration Context

In the residential local market platform, order payments bypass centralized escrow intermediaries to eliminate transaction processing fees and financial settlement delays. Instead, payments execute directly between the customer and merchant via VietQR dynamic image generation and mobile banking deep links.

The payment protocol operates statelessly across the application architecture:

1.  **Merchant Profile Configuration**: Storefront endpoints retrieve merchant banking metadata (`bank_id`, `account_no`, `account_name`) configured during stall onboarding.
2.  **Order Checkout Finalization**: Upon cart checkout, the system constructs a deterministic order reference identifier and exact VND order total.
3.  **Payload Generation**: The client application (`buyer-web` or `buyer-zalo-app`) dynamically compiles the VietQR dynamic image URL and the universal banking deeplink URL (`dl.vietqr.io`).
4.  **Execution & Direct Settlement**: The buyer either scans the dynamic QR code or taps a banking app deeplink to execute an instant transfer within their native mobile banking application.

## 2\. VietQR Dynamic Image Generator API Specification

The VietQR image generator endpoint dynamically renders a standardized National QR Code image containing embedded payment parameters.

### 2.1 Dynamic Image URL Structure

The dynamic image URL must conform to the following schema:

`https://vietqr.io/<BANK_ID>-<ACCOUNT_NO>-<TEMPLATE>.png?amount=<AMOUNT>&addInfo=<DESCRIPTION>&accountName=<ACCOUNT_NAME>`

### 2.2 Endpoint Path and Query Parameter Reference

|     |     |     |     |     |
| --- | --- | --- | --- | --- |
| Parameter | Placement | Data Type | Required | Description & Validation Rules |
| `BANK_ID` | Path | `String` | **Yes** | Standardized Vietnam Bank Identifier or BIN code (e.g., `vcb`, `mb`, `tcb`, `icb`, `bidv`, `acb`). |
| `ACCOUNT_NO` | Path | `String` | **Yes** | Beneficiary bank account number belonging to the merchant. Must contain digits or alphanumeric characters only. |
| `TEMPLATE` | Path | `String` | **Yes** | Image design template identifier. Standard values include `compact` (minimalist), `qr_only` (pure QR code), or `print` (full card layout). Defaults to `compact`. |
| `amount` | Query | `Integer` | **Yes** | Total transfer amount in VND. Must be a positive integer without decimals, commas, or currency symbols (e.g., `150000`). |
| `addInfo` | Query | `String` | **Yes** | Payment reference note / description. Must be URL-encoded, stripped of Vietnamese diacritics, and limited to 25 characters (e.g., `Thanh+toan+DH1024`). |
| `accountName` | Query | `String` | Optional | Name of the beneficiary account holder in uppercase non-diacritic text (e.g., `NGUYEN+VAN+A`). |

### 2.3 URL Encoding & Text Sanitization Rules

To ensure universal compatibility across banking scanners, client applications must apply strict string sanitization prior to URL construction:

- **Diacritic Removal**: All Vietnamese characters must be mapped to their non-diacritic ASCII equivalents (e.g., `Thanh toan don hang 1024`).
- **URL Encoding**: Special characters and spaces must be URL-encoded using `encodeURIComponent()` or standard plus-sign encoding (e.g., `Thanh+toan+DH1024`).
- **Amount Formatting**: Floating-point values or string inputs containing delimiters must be sanitized using integer parsing (e.g., `150000`).

## 3\. VietQR Universal Banking Deeplink Protocol Specification

The universal deeplink protocol (`dl.vietqr.io/pay`) allows client applications to trigger direct mobile app switches into the buyer's installed banking application with pre-filled payment fields.

### 3.1 Deeplink URL Structure

`https://dl.vietqr.io/pay?app=<APP_ID>&ba=<ACCOUNT_NO>@<BANK_CODE>&am=<AMOUNT>&tn=<DESCRIPTION>&bn=<ACCOUNT_NAME>&url=<REDIRECT_URL>`

### 3.2 Parameter Specification Matrix

|     |     |     |     |     |
| --- | --- | --- | --- | --- |
| Parameter | Field Name | Data Type | Requirement | Technical Syntax & Examples |
| `app` | Bank App Identifier | `String` | **Mandatory** | Lowercase bank application slug indicating target app to launch (e.g., `mb`, `vcb`, `tcb`, `icb`, `bidv`, `acb`, `ocb`, `tpb`). |
| `ba` | Beneficiary Account | `String` | **Mandatory** | Syntax: `ACCOUNT_NO@BANK_CODE`. Combined string of account number and short bank code (e.g., `ACCOUNT123@vcb` or `ACCOUNT456@mb`). |
| `am` | Transaction Amount | `Integer` | **Mandatory** | Numeric amount in VND formatted as a continuous digit string without spaces or formatting symbols (e.g., `150000`). |
| `tn` | Transfer Note | `String` | **Mandatory** | URL-encoded transaction context / order reference. Non-diacritic ASCII text (e.g., `Thanh+toan+DH1024`). |
| `bn` | Beneficiary Name | `String` | Optional | Beneficiary account holder name in uppercase non-diacritic format (e.g., `NGUYEN+VAN+A`). |
| `url` | Redirect Callback URL | `String` | Optional | Fully qualified HTTP or HTTPS return path after transaction completion in the bank app (e.g., `https://example.com/orders/order1024`). |

### 3.3 Supported Bank Application Slug (`APP_ID`) Registry

|     |     |     |     |
| --- | --- | --- | --- |
| Bank Name | Official Short Code | `APP_ID` Slug | Deep-Link Auto-Fill Support Level |
| Military Commercial Joint Stock Bank | MBBank | `mb` | **Tier 1 (Full Autofill)** |
| Vietnam Joint Stock Commercial Bank for Industry and Trade | VietinBank | `icb` | **Tier 1 (Full Autofill)** |
| Bank for Investment and Development of Vietnam | BIDV | `bidv` | **Tier 1 (Full Autofill)** |
| Asia Commercial Joint Stock Bank | ACB | `acb` | **Tier 1 (Full Autofill)** |
| Orient Commercial Joint Stock Bank | OCB | `ocb` | **Tier 1 (Full Autofill)** |
| Joint Stock Commercial Bank for Foreign Trade of Vietnam | Vietcombank | `vcb` | **Tier 2 (App Launch / Partial)** |
| Techcombank | Techcombank | `tcb` | **Tier 2 (App Launch / Partial)** |
| TPBank | TPBank | `tpb` | **Tier 2 (App Launch / Partial)** |

## 4\. Banking Application Technical Capabilities & Autofill Compatibility Matrix

Due to security sandboxing and proprietary deep-link handler implementations across Vietnamese financial institutions, mobile banking applications exhibit two distinct behaviors when invoked via `dl.vietqr.io`:

### 4.1 Tier 1: Full Automated Field Population (Autofill)

Banking applications in Tier 1 (including MBBank, VietinBank, BIDV, ACB, and OCB) parse all query parameters (`ba`, `am`, `tn`, `bn`) passed through the deep link.

Upon launch, the application securely authenticates the user (via Biometrics/PIN) and immediately redirects the user to the pre-filled transfer confirmation screen with beneficiary details, amount, and order description populated.

### 4.2 Tier 2: Application Launch with Home-Screen Landing (Manual Paste Required)

Certain banking applications restrict external deep-link parameter ingestion due to internal security protocols. When invoked, these applications launch successfully but stop at the user authentication or main dashboard screen without navigating directly to the transfer input form.

To mitigate this operational limitation, the client application must implement proactive fallback controls.

## 5\. Client UI/UX Dual-Display & Fallback Execution Framework

To ensure high transaction completion rates across all devices and banking applications, client interfaces must implement a multi-layered rendering strategy.

### 5.1 Responsive Interface Strategy Matrix

1.  **Desktop Web Environment**:
    - Mobile deep links are inactive on desktop operating systems. The interface must prioritize rendering the **Dynamic VietQR Image** at a minimum resolution of 300x300 pixels.
    - Provide prominent **Copy Account Number** and **Copy Transfer Note** utility buttons with immediate visual feedback (toast notification).
2.  **Mobile Web & Zalo Mini App Environment**:
    - Render a grid of primary bank icons (MB, Vietcombank, Techcombank, VietinBank, BIDV, ACB).
    - Tapping a bank icon triggers the corresponding `dl.vietqr.io/pay?app=<APP_ID>` link.
    - Display a persistent dynamic QR code card below the bank selector to allow manual screenshot scanning or nearby device scanning.

### 5.2 One-Click Clipboard Utility Specifications

For Tier 2 banks or desktop users, the UI must include one-touch clipboard actions:

- **Account Copy Action**: Copies raw beneficiary account number to clipboard.
- **Transfer Note Copy Action**: Copies sanitized transfer note parameter string to clipboard.
- **Amount Copy Action**: Copies exact integer amount value to clipboard.

## 6\. In-App Browser (IAB) Security Sandbox Mitigations

When buyers access the storefront from within embedded webviews inside messaging platforms (such as Zalo, Facebook Messenger, TikTok, or Instagram), the operating system's native application launcher is frequently blocked by the host app's In-App Browser (IAB) sandbox.

### 6.1 Technical Conflict Mechanism

Host application webviews restrict custom URI scheme launches (`intent://`, `bankapp://`, or universal links) to prevent unauthorized app switching. As a result, tapping a `dl.vietqr.io` link inside an embedded webview may fail silently or display a generic network error.

### 6.2 Mitigation & Escalation Protocols

Client applications must implement automated environment detection and user guidance:

1.  **User Agent Detection**: Inspect `navigator.userAgent` for embedded webview signatures (e.g., `Zalo`, `FBAN`, `FBAV`, `TikTok`).
2.  **System Banner Display**: When an IAB environment is detected, render an alert banner at the top of the payment screen:
    - *Message*: "If your banking app does not open automatically, please tap the menu (⋮) and choose **Open in Browser** (Safari / Chrome)."
3.  **Downloadable QR Option**: Provide a dedicated "Save QR Image to Gallery" button (`HTMLCanvasElement.toDataURL()` or direct image download), allowing buyers to save the payment QR code and open it inside their banking app's image scanner.
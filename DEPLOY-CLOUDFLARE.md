# Deploy Ziye on Cloudflare Pages + D1

Chi phí mục tiêu: **$0/tháng** trên gói Cloudflare Pages miễn phí và D1 miễn phí, cho một nhóm nhỏ 3–5 người.

Target cost: **$0/month** on the Cloudflare Pages free tier and the D1 free tier, for a small invited group.

## Tiếng Việt

### 1. Cài công cụ

Cần Node.js 22+, tài khoản Cloudflare, và Wrangler:

```bash
npm install
npx wrangler login
```

### 2. Tạo database D1

```bash
npx wrangler d1 create ziye
```

`wrangler.toml` đã có `database_id` của database `ziye`: `73be85e8-28f4-4a8b-ac24-f60ff32fa8ad`.

Chạy migration:

```bash
npx wrangler d1 migrations apply ziye --remote
```

### 3. Tạo Google OAuth client

1. Vào Google Cloud Console → APIs & Services → Credentials.
2. Tạo OAuth client loại **Web application**.
3. Authorized JavaScript origins: `http://127.0.0.1:5173` và `https://ziye-app.pages.dev`.
4. Copy Client ID. Ziye chỉ dùng ID token, không cần client secret.

### 4. Build

```bash
npm run build
```

Thư mục `dist/` là bản tĩnh. Pages Functions nằm trong `functions/`.

### 5. Tạo project Pages

Cách nhanh:

```bash
npx wrangler pages project create ziye-app
npx wrangler pages deploy dist --project-name ziye-app
```

Trong Cloudflare dashboard, mở Pages project → Settings → Functions, và bind D1:

- Variable name: `DB`
- D1 database: `ziye`

Thêm biến môi trường / secrets:

| Tên | Giá trị |
| --- | --- |
| `SESSION_SECRET` | chuỗi ngẫu nhiên dài, ví dụ kết quả của `openssl rand -hex 32` |
| `INVITE_CODE` | mã mời bí mật, lưu dạng secret |
| `ALLOWED_EMAILS` | `violet@example.com,ban@example.com` |
| `GOOGLE_CLIENT_ID` | Client ID của Google, nếu dùng đăng nhập Google |
| `MEDIA_BASE_URL` | `/library` |
| `DEV_AUTH_BYPASS` | `false` |

`SESSION_SECRET` nên lưu dạng secret. Không commit secret vào git.

Deploy lại sau khi bind D1 và thêm biến:

```bash
npm run build
npx wrangler pages deploy dist --project-name ziye-app
```

### 6. Kiểm tra

- Mở `https://ziye-app.pages.dev`.
- Lần đầu: email trong `ALLOWED_EMAILS` + mã mời `INVITE_CODE` + mật khẩu.
- Lần sau: đăng nhập bằng email + mật khẩu.
- Email ngoài danh sách bị từ chối.
- Đọc một chương trên điện thoại, rồi mở lại trên máy tính: tiến độ phải còn.
- Nút hồ sơ hiện **Đã đồng bộ**.

### 7. Chuyển ảnh và audio sang R2 sau này

1. Tạo bucket R2, bật public access hoặc custom domain.
2. Upload toàn bộ `public/library/`.
3. Đặt `MEDIA_BASE_URL` và `VITE_MEDIA_BASE_URL` thành URL public của bucket, ví dụ `https://media.example.com/library`.
4. Build và deploy lại nếu đổi biến `VITE_`. Runtime `MEDIA_BASE_URL` được app đọc từ `/api/config`, nên đổi biến Pages là đủ cho đường dẫn media.

Không cần sửa JSON truyện. Đường dẫn trong catalog vẫn là `covers/...` và `audio/...`.

### 8. Thêm bộ truyện mới

```bash
npm run import-kit -- path/to/Ziye-v17-batch.zip
npm run build
npx wrangler pages deploy dist --project-name ziye-app
```

Importer giữ nguyên chapter ID cũ. Không đánh số lại chương đã có. Thư viện hiện có 23 truyện, chương 0–143.

### 9. Cài lên iPad

Mở Ziye bằng Safari → Share → Add to Home Screen. Service worker cache trang và file đã mở để đọc offline. Nút **Tải để đọc offline** lưu chương, audio, từ và câu hỏi của một truyện. Tiến độ cá nhân không bị bản offline ghi đè.

## English

### 1. Tools

Use Node.js 22+, a Cloudflare account, and Wrangler:

```bash
npm install
npx wrangler login
```

### 2. Create the D1 database

```bash
npx wrangler d1 create ziye
```

`wrangler.toml` already contains the `ziye` database id `73be85e8-28f4-4a8b-ac24-f60ff32fa8ad`.

```bash
npx wrangler d1 migrations apply ziye --remote
```

### 3. Create a Google OAuth client

1. Google Cloud Console → APIs & Services → Credentials.
2. Create a **Web application** client.
3. Authorized JavaScript origins: `http://127.0.0.1:5173` and `https://ziye-app.pages.dev`.
4. Copy the Client ID. Ziye verifies the Google ID token and does not need a client secret.

### 4. Build and deploy

```bash
npm run build
npx wrangler pages project create ziye-app
npx wrangler pages deploy dist --project-name ziye-app
```

In the Pages project settings, bind D1 as `DB` and set:

| Name | Value |
| --- | --- |
| `SESSION_SECRET` | long random string |
| `INVITE_CODE` | secret invite code |
| `ALLOWED_EMAILS` | comma-separated invited emails |
| `GOOGLE_CLIENT_ID` | Google client ID, if Google sign-in is enabled |
| `MEDIA_BASE_URL` | `/library` |
| `DEV_AUTH_BYPASS` | `false` |

Redeploy after the binding and variables are saved.

### 5. Local preview

```bash
npm run dev
```

Local preview uses invited email + password against `.data/ziye.sqlite`. Set `ALLOWED_EMAILS`, `INVITE_CODE`, and `SESSION_SECRET` in `.dev.vars`. `DEV_AUTH_BYPASS` stays `false` unless you explicitly turn the demo bypass on.

### 6. Move media to R2

Upload `public/library/` to R2 and point `MEDIA_BASE_URL` at that public prefix. Story data keeps relative media paths, so no story JSON changes are required.

### 7. Add another story kit

```bash
npm run import-kit -- path/to/kit.zip
```

Existing chapter IDs are preserved. The library currently ships 23 stories covering chapters 0–143.

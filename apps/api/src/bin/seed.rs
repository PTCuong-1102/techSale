use sqlx::postgres::PgPoolOptions;
use std::collections::HashMap;
use std::path::Path;
use techsale_api::{
    common::{OrderStatus, PaymentMethod, PaymentStatus, TransactionStatus, UserRole},
    config::Config,
    modules::auth::service::hash_password,
};
use uuid::Uuid;

type SeedVariant = (
    &'static str,
    Option<&'static str>,
    Option<&'static str>,
    i64,
    i64,
    i32,
);

struct SeedProduct {
    name: &'static str,
    slug: &'static str,
    category_slug: &'static str,
    brand_slug: &'static str,
    device_kind: &'static str,
    accent: &'static str,
    short_desc: &'static str,
    desc: &'static str,
    is_featured: bool,
    specs: &'static [(&'static str, &'static str)],
    variants: &'static [SeedVariant],
}

fn generate_svg(kind: &str, name: &str, brand: &str, accent: &str, variant_label: &str) -> String {
    let icon_svg = match kind {
        "laptop" => format!(
            r##"<rect x="110" y="95" width="280" height="175" rx="12" fill="#0F172A" stroke="#334155" stroke-width="4"/>
               <rect x="122" y="107" width="256" height="148" rx="4" fill="{accent}" fill-opacity="0.14"/>
               <rect x="132" y="118" width="140" height="12" rx="4" fill="{accent}" fill-opacity="0.75"/>
               <rect x="132" y="140" width="90" height="8" rx="3" fill="#64748B" fill-opacity="0.5"/>
               <path d="M85 275 H415 L432 295 H68 Z" fill="#CBD5E1" stroke="#94A3B8" stroke-width="2"/>
               <rect x="215" y="279" width="70" height="5" rx="2.5" fill="#64748B"/>"##
        ),
        "phone" => format!(
            r##"<rect x="182" y="65" width="136" height="250" rx="24" fill="#0F172A" stroke="#334155" stroke-width="4"/>
               <rect x="192" y="78" width="116" height="224" rx="16" fill="{accent}" fill-opacity="0.15"/>
               <rect x="225" y="84" width="50" height="10" rx="5" fill="#0F172A"/>
               <circle cx="250" cy="180" r="32" fill="{accent}" fill-opacity="0.25"/>
               <circle cx="250" cy="180" r="16" fill="{accent}" fill-opacity="0.8"/>"##
        ),
        "tablet" => format!(
            r##"<rect x="135" y="75" width="230" height="230" rx="18" fill="#0F172A" stroke="#334155" stroke-width="4"/>
               <rect x="148" y="88" width="204" height="204" rx="10" fill="{accent}" fill-opacity="0.14"/>
               <rect x="170" y="120" width="120" height="14" rx="4" fill="{accent}" fill-opacity="0.8"/>
               <rect x="170" y="144" width="160" height="8" rx="3" fill="#64748B" fill-opacity="0.45"/>"##
        ),
        "audio" => format!(
            r##"<path d="M165 205 C165 125 335 125 335 205" fill="none" stroke="#1E293B" stroke-width="14" stroke-linecap="round"/>
               <rect x="146" y="192" width="38" height="72" rx="16" fill="{accent}"/>
               <rect x="316" y="192" width="38" height="72" rx="16" fill="{accent}"/>
               <circle cx="250" cy="220" r="24" fill="{accent}" fill-opacity="0.18"/>"##
        ),
        _ => format!(
            r##"<rect x="170" y="110" width="160" height="160" rx="28" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
               <rect x="195" y="135" width="110" height="110" rx="18" fill="{accent}" fill-opacity="0.18"/>
               <circle cx="250" cy="190" r="24" fill="{accent}"/>"##
        ),
    };

    let safe_name = name.replace('&', "&amp;").replace('<', "&lt;");
    let safe_brand = brand.replace('&', "&amp;").replace('<', "&lt;");
    let safe_variant = variant_label.replace('&', "&amp;").replace('<', "&lt;");

    format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500" viewBox="0 0 500 500">
  <rect width="500" height="500" fill="#F8FAFC"/>
  <rect x="24" y="24" width="452" height="452" rx="20" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="44" y="44" width="110" height="28" rx="14" fill="{accent}" fill-opacity="0.12"/>
  <text x="99" y="62" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700" fill="{accent}">{safe_brand}</text>
  {icon_svg}
  <text x="250" y="385" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="700" fill="#0F172A">{safe_name}</text>
  <text x="250" y="414" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="500" fill="#475569">{safe_variant}</text>
  <text x="250" y="446" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" fill="#94A3B8">techSale.vn • Chính hãng</text>
</svg>
"##
    )
}

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();
    let config = Config::from_env();

    let pool = PgPoolOptions::new()
        .max_connections(5)
        .connect(&config.database_url)
        .await
        .expect("Failed to connect to database");

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("Failed to run migrations");

    // 1. Seed Users (Admin + Demo Customer)
    let admin_hash = hash_password("Admin@123").expect("hash admin");
    let customer_hash = hash_password("Khach@123").expect("hash customer");

    sqlx::query(
        r#"
        INSERT INTO users (email, password_hash, full_name, phone, role, is_active)
        VALUES ('admin@techsale.vn', $1, 'Quản trị viên techSale', '0901000111', $2, TRUE)
        ON CONFLICT (email) DO NOTHING
        "#,
    )
    .bind(&admin_hash)
    .bind(UserRole::Admin)
    .execute(&pool)
    .await
    .expect("seed admin");

    let customer_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO users (email, password_hash, full_name, phone, role, is_active)
        VALUES ('khach@techsale.vn', $1, 'Nguyễn Minh Anh', '0905123456', $2, TRUE)
        ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
        RETURNING id
        "#,
    )
    .bind(&customer_hash)
    .bind(UserRole::User)
    .fetch_one(&pool)
    .await
    .expect("seed customer");

    sqlx::query("INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING")
        .bind(customer_id)
        .execute(&pool)
        .await
        .expect("seed customer cart");

    let addr_count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM addresses WHERE user_id = $1")
        .bind(customer_id)
        .fetch_one(&pool)
        .await
        .expect("count addresses");
    if addr_count.0 == 0 {
        sqlx::query(
            r#"
            INSERT INTO addresses (user_id, recipient_name, phone, province, district, ward, street_address, is_default)
            VALUES ($1, 'Nguyễn Minh Anh', '0905123456', 'TP. Hồ Chí Minh', 'Quận 1', 'Phường Bến Nghé', '68 Nguyễn Huệ', TRUE)
            "#,
        )
        .bind(customer_id)
        .execute(&pool)
        .await
        .expect("seed address");
    }

    // 2. Seed Categories (PRD §3.2)
    let root_cats = [
        ("Laptop", "laptop", 1),
        ("Điện thoại", "dien-thoai", 2),
        ("Máy tính bảng", "may-tinh-bang", 3),
        ("Phụ kiện", "phu-kien", 4),
    ];
    let mut cat_ids: HashMap<&str, Uuid> = HashMap::new();
    for (name, slug, order) in root_cats {
        let id: Uuid = sqlx::query_scalar(
            r#"
            INSERT INTO categories (parent_id, name, slug, display_order, is_active)
            VALUES (NULL, $1, $2, $3, TRUE)
            ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
            RETURNING id
            "#,
        )
        .bind(name)
        .bind(slug)
        .bind(order)
        .fetch_one(&pool)
        .await
        .expect("seed root category");
        cat_ids.insert(slug, id);
    }

    let sub_cats = [
        ("laptop", "Laptop Văn phòng", "laptop-van-phong", 1),
        ("laptop", "Laptop Gaming", "laptop-gaming", 2),
        ("laptop", "MacBook", "macbook", 3),
        ("dien-thoai", "iPhone", "iphone", 1),
        ("dien-thoai", "Samsung", "samsung-phone", 2),
        ("dien-thoai", "Xiaomi", "xiaomi-phone", 3),
        ("may-tinh-bang", "iPad", "ipad", 1),
        ("may-tinh-bang", "Android Tablet", "android-tablet", 2),
        ("phu-kien", "Tai nghe", "tai-nghe", 1),
        ("phu-kien", "Chuột & Bàn phím", "chuot-ban-phim", 2),
        ("phu-kien", "Sạc & Cáp", "sac-cap", 3),
        ("phu-kien", "Balo/Túi chống sốc", "balo-tui-chong-soc", 4),
    ];
    for (parent_slug, name, slug, order) in sub_cats {
        let parent_id = cat_ids[parent_slug];
        let id: Uuid = sqlx::query_scalar(
            r#"
            INSERT INTO categories (parent_id, name, slug, display_order, is_active)
            VALUES ($1, $2, $3, $4, TRUE)
            ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
            RETURNING id
            "#,
        )
        .bind(parent_id)
        .bind(name)
        .bind(slug)
        .bind(order)
        .fetch_one(&pool)
        .await
        .expect("seed sub category");
        cat_ids.insert(slug, id);
    }

    // 3. Seed Brands
    let brands = [
        ("Apple", "apple", "Hệ sinh thái Mac, iPhone, iPad chính hãng VN/A"),
        ("Dell", "dell", "Laptop doanh nhân XPS, Inspiron, Precision"),
        ("Asus", "asus", "ROG Gaming & Zenbook siêu mỏng nhẹ"),
        ("Lenovo", "lenovo", "ThinkPad bền bỉ & Legion Gaming hiệu năng cao"),
        ("HP", "hp", "HP Envy, Pavilion, Victus đa dụng"),
        ("Samsung", "samsung", "Galaxy S, Galaxy Tab & thiết bị thông minh"),
        ("Xiaomi", "xiaomi", "Điện thoại, Tablet hiệu năng cao giá tốt"),
        ("Sony", "sony", "Tai nghe chống ồn hàng đầu thế giới"),
        ("Logitech", "logitech", "Chuột, bàn phím cơ & thiết bị ngoại vi"),
        ("Anker", "anker", "Củ sạc GaN, cáp sạc nhanh và pin dự phòng"),
    ];
    let mut brand_ids: HashMap<&str, Uuid> = HashMap::new();
    for (name, slug, desc) in brands {
        let id: Uuid = sqlx::query_scalar(
            r#"
            INSERT INTO brands (name, slug, description)
            VALUES ($1, $2, $3)
            ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
            RETURNING id
            "#,
        )
        .bind(name)
        .bind(slug)
        .bind(desc)
        .fetch_one(&pool)
        .await
        .expect("seed brand");
        brand_ids.insert(slug, id);
    }

    // Resolve SVG output directory (apps/web/public/images/products)
    let img_dir = if Path::new("../web/public").exists() {
        Path::new("../web/public/images/products").to_path_buf()
    } else {
        Path::new("apps/web/public/images/products").to_path_buf()
    };
    let _ = std::fs::create_dir_all(&img_dir);

    // 4. Seed 20 Electronics Products
    let products: Vec<SeedProduct> = vec![
        SeedProduct {
            name: "MacBook Air M3 13-inch 2024",
            slug: "macbook-air-m3-13-inch",
            category_slug: "macbook",
            brand_slug: "apple",
            device_kind: "laptop",
            accent: "#2563EB",
            short_desc: "Chip Apple M3 8-core mạnh mẽ, màn hình Liquid Retina 13.6 inch, pin 18 giờ.",
            desc: "<p>MacBook Air M3 13-inch mang đến hiệu năng vượt trội trong thân máy nhôm nguyên khối chỉ 1.24 kg. Hỗ trợ Wi-Fi 6E, MagSafe 3 và xuất 2 màn hình ngoài.</p>",
            is_featured: true,
            specs: &[
                ("Vi xử lý (CPU)", "Apple M3 8-core (4 hiệu năng + 4 tiết kiệm)"),
                ("GPU", "8-core / 10-core Apple GPU"),
                ("Màn hình", "13.6 inch Liquid Retina (2560 x 1664), 500 nits"),
                ("Pin & Sạc", "52.6 Wh, lên đến 18 giờ, MagSafe 3"),
                ("Trọng lượng", "1.24 kg"),
            ],
            variants: &[
                ("MBA-M3-16-256-SLV", Some("Bạc"), Some("16GB / 256GB"), 27_990_000, 24_990_000, 12),
                ("MBA-M3-16-256-MDN", Some("Đêm xanh"), Some("16GB / 256GB"), 27_990_000, 24_990_000, 4),
                ("MBA-M3-16-512-SLV", Some("Bạc"), Some("16GB / 512GB"), 32_990_000, 29_990_000, 8),
                ("MBA-M3-24-512-STG", Some("Ánh sao"), Some("24GB / 512GB"), 37_990_000, 34_490_000, 0),
            ],
        },
        SeedProduct {
            name: "MacBook Pro 14 M4 Pro",
            slug: "macbook-pro-14-m4-pro",
            category_slug: "macbook",
            brand_slug: "apple",
            device_kind: "laptop",
            accent: "#0F172A",
            short_desc: "Sức mạnh M4 Pro 12-core, màn hình Liquid Retina XDR 120Hz chuẩn đồ họa.",
            desc: "<p>Dành cho lập trình viên, dựng phim 4K và kỹ sư AI với băng thông bộ nhớ 273GB/s cùng 3 cổng Thunderbolt 5.</p>",
            is_featured: true,
            specs: &[
                ("Vi xử lý (CPU)", "Apple M4 Pro 12-core"),
                ("Màn hình", "14.2 inch Liquid Retina XDR 120Hz, 1600 nits HDR"),
                ("Cổng kết nối", "3x Thunderbolt 5, HDMI, SDXC, MagSafe 3"),
                ("Trọng lượng", "1.60 kg"),
            ],
            variants: &[
                ("MBP14-M4P-24-512-BLK", Some("Đen không gian"), Some("24GB / 512GB"), 49_990_000, 47_490_000, 6),
                ("MBP14-M4P-24-1T-SLV", Some("Bạc"), Some("24GB / 1TB"), 54_990_000, 52_490_000, 3),
            ],
        },
        SeedProduct {
            name: "Dell XPS 13 9340 Core Ultra 7",
            slug: "dell-xps-13-9340",
            category_slug: "laptop-van-phong",
            brand_slug: "dell",
            device_kind: "laptop",
            accent: "#0284C7",
            short_desc: "Thiết kế CNC siêu tinh xảo, Intel Core Ultra 7 155H kèm NPU xử lý AI.",
            desc: "<p>Dell XPS 13 9340 thế hệ mới với viền InfinityEdge 4 cạnh siêu mỏng, bàn phím liền mạch và trọng lượng chỉ 1.19 kg.</p>",
            is_featured: true,
            specs: &[
                ("Vi xử lý (CPU)", "Intel Core Ultra 7 155H (16 nhân, 22 luồng)"),
                ("Màn hình", "13.4 inch FHD+ 120Hz / OLED 3K cảm ứng"),
                ("Chuẩn Wi-Fi", "Intel Killer Wi-Fi 7"),
                ("Trọng lượng", "1.19 kg"),
            ],
            variants: &[
                ("XPS13-9340-16-512-PLT", Some("Bạc Platinum"), Some("16GB / 512GB"), 42_990_000, 38_990_000, 7),
                ("XPS13-9340-32-1T-GRP", Some("Xám Graphite"), Some("32GB / 1TB"), 48_990_000, 44_990_000, 2),
            ],
        },
        SeedProduct {
            name: "Lenovo ThinkPad X1 Carbon Gen 12",
            slug: "lenovo-thinkpad-x1-carbon-gen-12",
            category_slug: "laptop-van-phong",
            brand_slug: "lenovo",
            device_kind: "laptop",
            accent: "#DC2626",
            short_desc: "Laptop doanh nhân siêu nhẹ 1.09 kg, bàn phím huyền thoại, độ bền chuẩn MIL-STD-810H.",
            desc: "<p>ThinkPad X1 Carbon Gen 12 tối ưu cho công việc cường độ cao với khung sợi carbon và cảm biến vân tay tích hợp trên bàn phím.</p>",
            is_featured: false,
            specs: &[
                ("Vi xử lý (CPU)", "Intel Core Ultra 7 155U"),
                ("Màn hình", "14 inch 2.8K OLED 120Hz chống chói"),
                ("Bảo mật", "Camera IR + Cảm biến vân tay + TPM 2.0"),
                ("Trọng lượng", "1.09 kg"),
            ],
            variants: &[
                ("X1C12-16-512-BLK", Some("Đen Carbon"), Some("16GB / 512GB"), 44_500_000, 39_900_000, 9),
                ("X1C12-32-1T-BLK", Some("Đen Carbon"), Some("32GB / 1TB"), 51_900_000, 46_900_000, 5),
            ],
        },
        SeedProduct {
            name: "ASUS Zenbook 14 OLED UX3405",
            slug: "asus-zenbook-14-oled-ux3405",
            category_slug: "laptop-van-phong",
            brand_slug: "asus",
            device_kind: "laptop",
            accent: "#1D4ED8",
            short_desc: "Màn hình Lumina OLED 3K 120Hz rực rỡ, pin 75Wh dùng trọn ngày làm việc.",
            desc: "<p>ASUS Zenbook 14 OLED cân bằng giữa tính di động 1.2 kg và hiệu suất Core Ultra cùng hệ thống loa Harman Kardon.</p>",
            is_featured: false,
            specs: &[
                ("Vi xử lý (CPU)", "Intel Core Ultra 5 125H / Ultra 7 155H"),
                ("Màn hình", "14 inch 3K OLED 120Hz, 100% DCI-P3"),
                ("Pin", "75 Wh, sạc nhanh USB-C 65W"),
                ("Trọng lượng", "1.20 kg"),
            ],
            variants: &[
                ("ZEN14-U5-16-512-BLU", Some("Xanh Ponder"), Some("U5 / 16GB / 512GB"), 26_990_000, 23_490_000, 14),
                ("ZEN14-U7-32-1T-SLV", Some("Bạc Sương"), Some("U7 / 32GB / 1TB"), 33_990_000, 29_990_000, 6),
            ],
        },
        SeedProduct {
            name: "ASUS ROG Strix G16 RTX 4060",
            slug: "asus-rog-strix-g16-rtx4060",
            category_slug: "laptop-gaming",
            brand_slug: "asus",
            device_kind: "laptop",
            accent: "#DC2626",
            short_desc: "Core i7-13650HX kết hợp RTX 4060 8GB TGP 140W, tản nhiệt 3 quạt Tri-Fan.",
            desc: "<p>Cỗ máy chiến game AAA và render 3D mạnh mẽ với màn hình ROG Nebula 16 inch 165Hz chuẩn 100% sRGB.</p>",
            is_featured: true,
            specs: &[
                ("Vi xử lý (CPU)", "Intel Core i7-13650HX (14 nhân 20 luồng)"),
                ("Card đồ họa", "NVIDIA GeForce RTX 4060 8GB GDDR6 (140W)"),
                ("Màn hình", "16 inch FHD+ 165Hz / QHD+ 240Hz"),
                ("Tản nhiệt", "Keo kim loại lỏng Conductonaut Extreme"),
            ],
            variants: &[
                ("ROG-G16-16-512-GRY", Some("Xám Eclipse"), Some("16GB / 512GB / RTX 4060"), 36_990_000, 32_990_000, 8),
                ("ROG-G16-32-1T-GRY", Some("Xám Eclipse"), Some("32GB / 1TB / RTX 4060"), 41_990_000, 37_490_000, 3),
            ],
        },
        SeedProduct {
            name: "Lenovo Legion 5 Pro 16IRX9",
            slug: "lenovo-legion-5-pro-16irx9",
            category_slug: "laptop-gaming",
            brand_slug: "lenovo",
            device_kind: "laptop",
            accent: "#2563EB",
            short_desc: "Intel Core i9-14900HX, RTX 4070 8GB, màn hình WQXGA 240Hz 500 nits.",
            desc: "<p>Legion 5 Pro tối ưu luồng khí ColdFront giúp giữ xung nhịp ổn định trong suốt phiên gaming kéo dài.</p>",
            is_featured: false,
            specs: &[
                ("Vi xử lý (CPU)", "Intel Core i9-14900HX"),
                ("Card đồ họa", "NVIDIA GeForce RTX 4070 8GB"),
                ("Màn hình", "16 inch WQXGA (2560 x 1600) 240Hz"),
                ("Trọng lượng", "2.50 kg"),
            ],
            variants: &[
                ("LEG5P-16-1T-GRY", Some("Xám Onyx"), Some("16GB / 1TB / RTX 4070"), 47_990_000, 43_990_000, 5),
                ("LEG5P-32-1T-WHT", Some("Trắng Glacier"), Some("32GB / 1TB / RTX 4070"), 51_990_000, 46_990_000, 4),
            ],
        },
        SeedProduct {
            name: "HP Victus 16 Ryzen 7 RTX 4050",
            slug: "hp-victus-16-ryzen-7",
            category_slug: "laptop-gaming",
            brand_slug: "hp",
            device_kind: "laptop",
            accent: "#0F172A",
            short_desc: "Lựa chọn gaming & đồ họa tầm trung tối ưu chi phí với Ryzen 7 8845HS.",
            desc: "<p>HP Victus 16 sở hữu thiết kế tối giản phù hợp cả giảng đường lẫn giải trí, hỗ trợ nâng cấp RAM DDR5 dễ dàng.</p>",
            is_featured: false,
            specs: &[
                ("Vi xử lý (CPU)", "AMD Ryzen 7 8845HS"),
                ("Card đồ họa", "NVIDIA GeForce RTX 4050 6GB"),
                ("Màn hình", "16.1 inch FHD 144Hz IPS"),
                ("Pin", "70 Wh, sạc nhanh 50% trong 30 phút"),
            ],
            variants: &[
                ("VIC16-16-512-BLK", Some("Đen Mica"), Some("16GB / 512GB / RTX 4050"), 26_490_000, 22_990_000, 11),
            ],
        },
        SeedProduct {
            name: "iPhone 16 Pro Max Chính hãng VN/A",
            slug: "iphone-16-pro-max",
            category_slug: "iphone",
            brand_slug: "apple",
            device_kind: "phone",
            accent: "#B45309",
            short_desc: "Khung Titan cấp 5, chip A18 Pro, nút Camera Control và màn hình 6.9 inch.",
            desc: "<p>iPhone 16 Pro Max hỗ trợ quay video 4K Dolby Vision 120fps, zoom quang học 5x và thời lượng pin dài nhất từng có trên iPhone.</p>",
            is_featured: true,
            specs: &[
                ("Chip xử lý", "Apple A18 Pro (3nm thế hệ 2)"),
                ("Màn hình", "6.9 inch Super Retina XDR ProMotion 120Hz"),
                ("Camera sau", "48MP Fusion + 48MP Ultra Wide + 12MP Tele 5x"),
                ("Chất liệu", "Titan tự nhiên cấp 5, mặt kính Ceramic Shield"),
            ],
            variants: &[
                ("IP16PM-256-DTN", Some("Titan Sa Mạc"), Some("256GB"), 34_990_000, 32_490_000, 15),
                ("IP16PM-256-NAT", Some("Titan Tự Nhiên"), Some("256GB"), 34_990_000, 32_490_000, 7),
                ("IP16PM-512-DTN", Some("Titan Sa Mạc"), Some("512GB"), 40_990_000, 38_490_000, 4),
                ("IP16PM-512-BLK", Some("Titan Đen"), Some("512GB"), 40_990_000, 38_490_000, 9),
            ],
        },
        SeedProduct {
            name: "iPhone 16 Chính hãng VN/A",
            slug: "iphone-16-chinh-hang",
            category_slug: "iphone",
            brand_slug: "apple",
            device_kind: "phone",
            accent: "#2563EB",
            short_desc: "Chip A18, nút Tác vụ & Điều khiển Camera, màu sắc trẻ trung.",
            desc: "<p>iPhone 16 trang bị camera dọc hỗ trợ quay không gian, chip A18 tối ưu cho Apple Intelligence.</p>",
            is_featured: false,
            specs: &[
                ("Chip xử lý", "Apple A18"),
                ("Màn hình", "6.1 inch OLED Super Retina XDR"),
                ("Camera", "48MP Fusion 2x Telephoto + 12MP Ultra Wide"),
                ("Cổng sạc", "USB-C"),
            ],
            variants: &[
                ("IP16-128-BLU", Some("Xanh Lưu Ly"), Some("128GB"), 22_990_000, 20_990_000, 18),
                ("IP16-128-BLK", Some("Đen"), Some("128GB"), 22_990_000, 20_990_000, 10),
                ("IP16-256-PNK", Some("Hồng"), Some("256GB"), 25_990_000, 23_990_000, 6),
            ],
        },
        SeedProduct {
            name: "Samsung Galaxy S24 Ultra 5G",
            slug: "samsung-galaxy-s24-ultra",
            category_slug: "samsung-phone",
            brand_slug: "samsung",
            device_kind: "phone",
            accent: "#475569",
            short_desc: "Khung viền Titan, bút S Pen tích hợp, Galaxy AI dịch trực tiếp và camera 200MP.",
            desc: "<p>Flagship hàng đầu từ Samsung với màn hình Dynamic AMOLED 2X phẳng chống phản chiếu Gorilla Armor.</p>",
            is_featured: true,
            specs: &[
                ("Chip xử lý", "Snapdragon 8 Gen 3 for Galaxy"),
                ("Màn hình", "6.8 inch QHD+ Dynamic AMOLED 2X 120Hz"),
                ("Camera", "200MP chính + 50MP Tele 5x + 10MP Tele 3x"),
                ("Pin & Sạc", "5000 mAh, sạc nhanh 45W"),
            ],
            variants: &[
                ("S24U-12-256-GRY", Some("Xám Titan"), Some("12GB / 256GB"), 33_990_000, 26_990_000, 10),
                ("S24U-12-512-BLK", Some("Đen Titan"), Some("12GB / 512GB"), 37_490_000, 30_490_000, 5),
            ],
        },
        SeedProduct {
            name: "Xiaomi 14 Ultra 5G Leica",
            slug: "xiaomi-14-ultra-leica",
            category_slug: "xiaomi-phone",
            brand_slug: "xiaomi",
            device_kind: "phone",
            accent: "#0F172A",
            short_desc: "Cụm 4 camera Leica Summilux 50MP, cảm biến 1 inch LYT-900 khẩu độ biến thiên.",
            desc: "<p>Xiaomi 14 Ultra mang lại chất ảnh nhiếp ảnh chuyên nghiệp với ống kính quang học Leica thế hệ mới.</p>",
            is_featured: false,
            specs: &[
                ("Chip xử lý", "Snapdragon 8 Gen 3"),
                ("Màn hình", "6.73 inch LTPO AMOLED 120Hz 3000 nits"),
                ("Camera", "Leica 50MP 1-inch + Dual Telephoto 3.2x & 5x"),
                ("Pin & Sạc", "5000 mAh, sạc nhanh 90W có dây"),
            ],
            variants: &[
                ("XM14U-16-512-BLK", Some("Đen Da"), Some("16GB / 512GB"), 32_990_000, 27_990_000, 6),
                ("XM14U-16-512-WHT", Some("Trắng Da"), Some("16GB / 512GB"), 32_990_000, 27_990_000, 3),
            ],
        },
        SeedProduct {
            name: "iPad Air M2 11-inch Wi-Fi",
            slug: "ipad-air-m2-11-inch",
            category_slug: "ipad",
            brand_slug: "apple",
            device_kind: "tablet",
            accent: "#2563EB",
            short_desc: "Chip M2 hiệu năng cao, hỗ trợ Apple Pencil Pro và Magic Keyboard.",
            desc: "<p>iPad Air M2 nâng tầm trải nghiệm học tập, ghi chú và sáng tạo nội dung với camera trước đặt ngang Center Stage.</p>",
            is_featured: true,
            specs: &[
                ("Chip xử lý", "Apple M2 8-core CPU / 9-core GPU"),
                ("Màn hình", "11 inch Liquid Retina IPS, dải màu P3"),
                ("Kết nối", "Wi-Fi 6E, USB-C"),
                ("Trọng lượng", "462 g"),
            ],
            variants: &[
                ("IPADAIR-M2-128-BLU", Some("Xanh Dương"), Some("128GB Wi-Fi"), 16_990_000, 15_490_000, 14),
                ("IPADAIR-M2-256-GRY", Some("Xám Không Gian"), Some("256GB Wi-Fi"), 19_490_000, 17_990_000, 8),
            ],
        },
        SeedProduct {
            name: "iPad Pro M4 11-inch Ultra Retina XDR",
            slug: "ipad-pro-m4-11-inch",
            category_slug: "ipad",
            brand_slug: "apple",
            device_kind: "tablet",
            accent: "#0F172A",
            short_desc: "Siêu mỏng 5.3mm, màn hình Tandem OLED xuất sắc, chip Apple M4.",
            desc: "<p>Chiếc iPad mỏng nhất và mạnh nhất từ Apple, tối ưu cho thiết kế đồ họa 3D và chỉnh sửa video ProRes.</p>",
            is_featured: false,
            specs: &[
                ("Chip xử lý", "Apple M4"),
                ("Màn hình", "11 inch Tandem OLED 120Hz"),
                ("Độ mỏng", "5.3 mm"),
            ],
            variants: &[
                ("IPADPRO-M4-256-BLK", Some("Đen Không Gian"), Some("256GB Wi-Fi"), 28_990_000, 26_990_000, 0),
                ("IPADPRO-M4-512-SLV", Some("Bạc"), Some("512GB Wi-Fi"), 34_490_000, 32_490_000, 0),
            ],
        },
        SeedProduct {
            name: "Samsung Galaxy Tab S9 FE Wi-Fi",
            slug: "samsung-galaxy-tab-s9-fe",
            category_slug: "android-tablet",
            brand_slug: "samsung",
            device_kind: "tablet",
            accent: "#059669",
            short_desc: "Tặng kèm bút S Pen chống nước IP68, màn hình 90Hz mượt mà.",
            desc: "<p>Galaxy Tab S9 FE là máy tính bảng tầm trung đáng mua nhất cho sinh viên và dân văn phòng với Samsung DeX.</p>",
            is_featured: false,
            specs: &[
                ("Chip xử lý", "Exynos 1380"),
                ("Màn hình", "10.9 inch IPS 90Hz"),
                ("Kháng nước", "IP68 (cả máy và bút S Pen)"),
                ("Pin", "8000 mAh"),
            ],
            variants: &[
                ("TABS9FE-6-128-MNT", Some("Xanh Mint"), Some("6GB / 128GB"), 9_990_000, 8_290_000, 16),
                ("TABS9FE-8-256-GRY", Some("Xám"), Some("8GB / 256GB"), 11_990_000, 9_990_000, 7),
            ],
        },
        SeedProduct {
            name: "Xiaomi Pad 6 11-inch 144Hz",
            slug: "xiaomi-pad-6",
            category_slug: "android-tablet",
            brand_slug: "xiaomi",
            device_kind: "tablet",
            accent: "#2563EB",
            short_desc: "Màn hình 2.8K 144Hz, Snapdragon 870, khung kim loại nguyên khối giá cực tốt.",
            desc: "<p>Xiaomi Pad 6 mang lại màn hình sắc nét, 4 loa Dolby Atmos và cổng USB 3.2 xuất hình ảnh 4K.</p>",
            is_featured: false,
            specs: &[
                ("Chip xử lý", "Qualcomm Snapdragon 870"),
                ("Màn hình", "11 inch 2880 x 1800, 144Hz"),
                ("Pin & Sạc", "8840 mAh, sạc nhanh 33W"),
            ],
            variants: &[
                ("XMPAD6-8-128-GRY", Some("Xám Gravity"), Some("8GB / 128GB"), 9_490_000, 7_690_000, 20),
                ("XMPAD6-8-256-BLU", Some("Xanh Mist"), Some("8GB / 256GB"), 10_490_000, 8_690_000, 9),
            ],
        },
        SeedProduct {
            name: "Sony WH-1000XM5 Chống ồn Chủ động",
            slug: "sony-wh-1000xm5",
            category_slug: "tai-nghe",
            brand_slug: "sony",
            device_kind: "audio",
            accent: "#0F172A",
            short_desc: "8 micro chống ồn ANC đỉnh cao, pin 30 giờ, hỗ trợ LDAC Hi-Res Audio.",
            desc: "<p>Sony WH-1000XM5 tích hợp hai bộ xử lý V1 & QN1 cho khả năng khử ồn vượt trội khi di chuyển và làm việc.</p>",
            is_featured: true,
            specs: &[
                ("Chống ồn", "ANC 8 Micro với bộ xử lý V1 + QN1"),
                ("Thời lượng pin", "30 giờ (bật ANC), sạc 3 phút dùng 3 giờ"),
                ("Kết nối", "Bluetooth 5.2, Đa điểm 2 thiết bị"),
                ("Trọng lượng", "250 g"),
            ],
            variants: &[
                ("SONY-XM5-BLK", Some("Đen"), None, 8_490_000, 6_990_000, 15),
                ("SONY-XM5-SLV", Some("Bạc Platinum"), None, 8_490_000, 6_990_000, 4),
            ],
        },
        SeedProduct {
            name: "Logitech MX Master 3S Không dây",
            slug: "logitech-mx-master-3s",
            category_slug: "chuot-ban-phim",
            brand_slug: "logitech",
            device_kind: "acc",
            accent: "#334155",
            short_desc: "Con lăn điện từ MagSpeed 1000 dòng/giây, click siêu êm, cảm biến 8000 DPI.",
            desc: "<p>Chuột công thái học chuẩn mực cho lập trình viên và nhà thiết kế, kết nối cùng lúc 3 máy qua Bluetooth hoặc Logi Bolt.</p>",
            is_featured: false,
            specs: &[
                ("Cảm biến", "Darkfield 8000 DPI (chạy trên mặt kính)"),
                ("Độ ồn phím", "Quiet Click giảm 90% tiếng ồn"),
                ("Pin", "Sạc USB-C, dùng tối đa 70 ngày"),
            ],
            variants: &[
                ("LOGI-MX3S-GRP", Some("Xám Graphite"), None, 2_490_000, 2_190_000, 25),
                ("LOGI-MX3S-WHT", Some("Trắng Xám"), None, 2_490_000, 2_190_000, 12),
            ],
        },
        SeedProduct {
            name: "Anker Prime 67W GaN 3 Cổng (2C + 1A)",
            slug: "anker-prime-67w-gan-3-cong",
            category_slug: "sac-cap",
            brand_slug: "anker",
            device_kind: "acc",
            accent: "#0284C7",
            short_desc: "Công nghệ GaNPrime siêu nhỏ gọn, sạc nhanh cùng lúc MacBook Air và iPhone.",
            desc: "<p>Củ sạc Anker Prime 67W kiểm soát nhiệt độ ActiveShield 2.0 đo 3 triệu lần/ngày đảm bảo an toàn tuyệt đối.</p>",
            is_featured: false,
            specs: &[
                ("Công suất tối đa", "67W USB-C PD / PPS"),
                ("Cổng sạc", "2x USB-C + 1x USB-A"),
                ("Kích thước", "Nhỏ hơn 51% so với sạc 67W gốc"),
            ],
            variants: &[
                ("ANK-67W-BLK", Some("Đen"), Some("Chân gập US"), 1_290_000, 950_000, 30),
                ("ANK-67W-SLV", Some("Bạc"), Some("Chân gập US"), 1_290_000, 990_000, 14),
            ],
        },
        SeedProduct {
            name: "Balo Chống sốc TechPack 16-inch Chống nước",
            slug: "balo-chong-soc-techpack-16",
            category_slug: "balo-tui-chong-soc",
            brand_slug: "lenovo",
            device_kind: "acc",
            accent: "#475569",
            short_desc: "Ngăn laptop đệm khí 360 độ cho máy đến 16 inch, vải trượt nước cao cấp.",
            desc: "<p>Thiết kế tối giản gọn gàng cho dân công nghệ với nhiều ngăn chia phụ kiện sạc, chuột, ổ cứng di động.</p>",
            is_featured: false,
            specs: &[
                ("Kích thước Laptop", "Tối đa 16 inch"),
                ("Chất liệu", "Polyester 900D phủ chống thấm"),
                ("Dung tích", "20 Lít"),
            ],
            variants: &[
                ("BP-TECH16-BLK", Some("Đen Obsidian"), None, 1_190_000, 890_000, 22),
                ("BP-TECH16-GRY", Some("Xám Tro"), None, 1_190_000, 890_000, 5),
            ],
        },
    ];

    for p in &products {
        let thumb_filename = format!("{}.svg", p.slug);
        let thumb_url = format!("/images/products/{thumb_filename}");

        let first_var_label = p
            .variants
            .first()
            .map(|v| match (v.2, v.1) {
                (Some(c), Some(cl)) => format!("{c} • {cl}"),
                (Some(c), None) => c.to_string(),
                (None, Some(cl)) => cl.to_string(),
                (None, None) => "Chính hãng".to_string(),
            })
            .unwrap_or_default();

        let svg_content = generate_svg(
            p.device_kind,
            p.name,
            p.brand_slug.to_uppercase().as_str(),
            p.accent,
            &first_var_label,
        );
        let _ = std::fs::write(img_dir.join(&thumb_filename), svg_content);

        let existing_pid: Option<Uuid> =
            sqlx::query_scalar("SELECT id FROM products WHERE slug = $1")
                .bind(p.slug)
                .fetch_optional(&pool)
                .await
                .expect("check product slug");

        if existing_pid.is_some() {
            continue;
        }

        let specs_json = serde_json::Value::Array(
            p.specs
                .iter()
                .map(|(k, v)| serde_json::json!({ "label": k, "value": v }))
                .collect(),
        );

        let product_id: Uuid = sqlx::query_scalar(
            r#"
            INSERT INTO products (
                category_id, brand_id, name, slug, short_description, description,
                specifications, thumbnail_url, is_featured, is_active
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE)
            RETURNING id
            "#,
        )
        .bind(cat_ids[p.category_slug])
        .bind(brand_ids[p.brand_slug])
        .bind(p.name)
        .bind(p.slug)
        .bind(p.short_desc)
        .bind(p.desc)
        .bind(specs_json)
        .bind(&thumb_url)
        .bind(p.is_featured)
        .fetch_one(&pool)
        .await
        .expect("insert product");

        let mut variant_ids = Vec::new();
        for (idx, (sku, color, config, orig, sale, stock)) in p.variants.iter().enumerate() {
            let vid: Uuid = sqlx::query_scalar(
                r#"
                INSERT INTO product_variants (
                    product_id, sku, color, configuration, original_price, sale_price, stock_quantity, is_active
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
                RETURNING id
                "#,
            )
            .bind(product_id)
            .bind(sku)
            .bind(color)
            .bind(config)
            .bind(orig)
            .bind(sale)
            .bind(stock)
            .fetch_one(&pool)
            .await
            .expect("insert variant");
            variant_ids.push(vid);

            let var_img_name = format!("{}-{}.svg", p.slug, idx + 1);
            let var_label = match (config, color) {
                (Some(c), Some(cl)) => format!("{c} • {cl}"),
                (Some(c), None) => c.to_string(),
                (None, Some(cl)) => cl.to_string(),
                (None, None) => "Phiên bản tiêu chuẩn".to_string(),
            };
            let var_svg = generate_svg(
                p.device_kind,
                p.name,
                p.brand_slug.to_uppercase().as_str(),
                p.accent,
                &var_label,
            );
            let _ = std::fs::write(img_dir.join(&var_img_name), var_svg);

            sqlx::query(
                r#"
                INSERT INTO product_images (product_id, variant_id, image_url, alt_text, display_order, is_primary)
                VALUES ($1, $2, $3, $4, $5, $6)
                "#,
            )
            .bind(product_id)
            .bind(vid)
            .bind(format!("/images/products/{var_img_name}"))
            .bind(format!("{} - {}", p.name, var_label))
            .bind(idx as i32)
            .bind(idx == 0)
            .execute(&pool)
            .await
            .expect("insert product image");
        }
    }

    // 5. Seed sample orders if none exist (so Admin Dashboard & Order History have rich initial data)
    let order_count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM orders")
        .fetch_one(&pool)
        .await
        .expect("count orders");

    if order_count.0 == 0 {
        let sample_variant: Option<(Uuid, String, i64, String)> = sqlx::query_as(
            r#"
            SELECT pv.id, pv.sku, pv.sale_price, p.name
            FROM product_variants pv
            INNER JOIN products p ON p.id = pv.product_id
            WHERE pv.sku = 'MBA-M3-16-256-SLV'
            "#,
        )
        .fetch_optional(&pool)
        .await
        .expect("fetch sample variant");

        if let Some((vid, sku, price, pname)) = sample_variant {
            let addr_snap = serde_json::json!({
                "recipient_name": "Nguyễn Minh Anh",
                "phone": "0905123456",
                "province": "TP. Hồ Chí Minh",
                "district": "Quận 1",
                "ward": "Phường Bến Nghé",
                "street_address": "68 Nguyễn Huệ"
            });

            let oid1: Uuid = sqlx::query_scalar(
                r#"
                INSERT INTO orders (
                    order_code, user_id, order_status, payment_method, payment_status,
                    subtotal, shipping_fee, total_amount, shipping_address_snapshot, created_at
                )
                VALUES ('TS-20261208-1001', $1, $2, $3, $4, $5, 0, $5, $6, NOW() - INTERVAL '1 day')
                RETURNING id
                "#,
            )
            .bind(customer_id)
            .bind(OrderStatus::Delivered)
            .bind(PaymentMethod::Cod)
            .bind(PaymentStatus::Paid)
            .bind(price)
            .bind(&addr_snap)
            .fetch_one(&pool)
            .await
            .expect("seed order 1");

            sqlx::query(
                r#"
                INSERT INTO order_items (
                    order_id, variant_id, product_name_snapshot, variant_name_snapshot,
                    sku_snapshot, unit_price, quantity, line_total
                )
                VALUES ($1, $2, $3, '16GB / 256GB - Bạc', $4, $5, 1, $5)
                "#,
            )
            .bind(oid1)
            .bind(vid)
            .bind(&pname)
            .bind(&sku)
            .bind(price)
            .execute(&pool)
            .await
            .expect("seed order_item 1");

            let oid2: Uuid = sqlx::query_scalar(
                r#"
                INSERT INTO orders (
                    order_code, payment_ref, user_id, order_status, payment_method, payment_status,
                    subtotal, shipping_fee, total_amount, shipping_address_snapshot, created_at
                )
                VALUES ('TS-20261209-1002', 900001002, $1, $2, $3, $4, $5, 0, $5, $6, NOW() - INTERVAL '2 hours')
                RETURNING id
                "#,
            )
            .bind(customer_id)
            .bind(OrderStatus::Pending)
            .bind(PaymentMethod::Online)
            .bind(PaymentStatus::Paid)
            .bind(price)
            .bind(&addr_snap)
            .fetch_one(&pool)
            .await
            .expect("seed order 2");

            sqlx::query(
                r#"
                INSERT INTO order_items (
                    order_id, variant_id, product_name_snapshot, variant_name_snapshot,
                    sku_snapshot, unit_price, quantity, line_total
                )
                VALUES ($1, $2, $3, '16GB / 256GB - Bạc', $4, $5, 1, $5)
                "#,
            )
            .bind(oid2)
            .bind(vid)
            .bind(&pname)
            .bind(&sku)
            .bind(price)
            .execute(&pool)
            .await
            .expect("seed order_item 2");

            sqlx::query(
                r#"
                INSERT INTO payment_transactions (
                    order_id, provider, provider_tx_id, amount, status, raw_webhook_payload
                )
                VALUES ($1, 'MOCK', 'MOCK-SEED-1002', $2, $3, $4)
                "#,
            )
            .bind(oid2)
            .bind(price)
            .bind(TransactionStatus::Success)
            .bind(serde_json::json!({
                "order_code": "TS-20261209-1002",
                "provider_tx_id": "MOCK-SEED-1002",
                "amount": price,
                "status": "PAID"
            }))
            .execute(&pool)
            .await
            .expect("seed payment_transaction");
        }
    }

    println!("techSale seed completed successfully!");
}

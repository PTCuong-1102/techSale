"use client";

import Link from "next/link";
import { useSyncExternalStore, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  DollarSign,
  PackageCheck,
  ShoppingBag,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, type ApiSchemas } from "@/lib/api-client";
import {
  formatDateShort,
  formatDateTime,
  formatVariantLabel,
  formatVnd,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/shared/status-badge";

type SummaryRange = "today" | "7d" | "30d";
type ChartRange = "7d" | "30d";

const SUMMARY_RANGE_LABELS: Record<SummaryRange, string> = {
  today: "Hôm nay",
  "7d": "7 ngày qua",
  "30d": "30 ngày qua",
};

const CHART_RANGE_LABELS: Record<ChartRange, string> = {
  "7d": "7 ngày qua",
  "30d": "30 ngày qua",
};

function formatAxisVnd(value: number): string {
  if (value === 0) return "0";
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}tỷ`;
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(value);
}

function formatChartDate(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return dateStr;
}

type RevenueChartPoint = ApiSchemas["RevenueChartPointDto"];

function RevenueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: RevenueChartPoint }>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-slate-900">
        {formatDateShort(point.date)}
      </p>
      <p className="mt-1 font-bold text-blue-600 tabular-nums">
        Doanh thu: {formatVnd(point.revenue)}
      </p>
      <p className="text-slate-600 tabular-nums">
        Số đơn hợp lệ: {point.orders_count} đơn
      </p>
    </div>
  );
}

const EMPTY_SUBSCRIBE = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function AdminDashboardPage() {
  const [summaryRange, setSummaryRange] = useState<SummaryRange>("30d");
  const [chartRange, setChartRange] = useState<ChartRange>("7d");
  const chartMounted = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    getClientSnapshot,
    getServerSnapshot
  );

  const summaryQuery = useQuery({
    queryKey: ["admin", "dashboard", "summary", summaryRange],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/dashboard/summary", {
        params: { query: { range: summaryRange } },
      });
      if (error) throw error;
      return data.data;
    },
  });

  const chartQuery = useQuery({
    queryKey: ["admin", "dashboard", "revenue-chart", chartRange],
    queryFn: async () => {
      const { data, error } = await api.GET(
        "/api/v1/admin/dashboard/revenue-chart",
        {
          params: { query: { range: chartRange } },
        }
      );
      if (error) throw error;
      return data.data;
    },
  });

  const lowStockQuery = useQuery({
    queryKey: ["admin", "dashboard", "low-stock"],
    queryFn: async () => {
      const { data, error } = await api.GET(
        "/api/v1/admin/dashboard/low-stock"
      );
      if (error) throw error;
      return data.data;
    },
  });

  const recentOrdersQuery = useQuery({
    queryKey: ["admin", "orders", "recent"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/orders", {
        params: { query: { page: 1, limit: 5 } },
      });
      if (error) throw error;
      return data.data;
    },
  });

  const summary = summaryQuery.data;
  const chartData = chartQuery.data ?? [];
  const lowStock = lowStockQuery.data ?? [];
  const recentOrders = recentOrdersQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Tổng quan hệ thống
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Theo dõi doanh thu, đơn hàng chờ xử lý và cảnh báo tồn kho theo thời
          gian thực.
        </p>
      </div>

      {/* Row 1: 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Revenue */}
        <Card className="border border-slate-200 bg-white ring-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-slate-500">
              Tổng doanh thu
            </CardTitle>
            <Select
              value={summaryRange}
              onValueChange={(val) => {
                if (val === "today" || val === "7d" || val === "30d") {
                  setSummaryRange(val);
                  if (val === "30d") setChartRange("30d");
                  if (val === "7d") setChartRange("7d");
                }
              }}
            >
              <SelectTrigger
                size="sm"
                className="h-7 border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
              >
                <SelectValue>
                  {(v: string | null) =>
                    SUMMARY_RANGE_LABELS[(v as SummaryRange) || "30d"]
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="today">Hôm nay</SelectItem>
                <SelectItem value="7d">7 ngày qua</SelectItem>
                <SelectItem value="30d">30 ngày qua</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            {summaryQuery.isLoading ? (
              <Skeleton className="h-8 w-40" />
            ) : (
              <div className="flex items-center justify-between gap-2">
                <p className="text-2xl font-bold text-slate-900 tabular-nums">
                  {formatVnd(summary?.total_revenue ?? 0)}
                </p>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <DollarSign className="h-5 w-5" strokeWidth={1.75} />
                </div>
              </div>
            )}
            <p className="mt-1.5 text-xs text-slate-500">
              Đơn đã thanh toán hoặc hoàn thành
            </p>
          </CardContent>
        </Card>

        {/* KPI 2: Pending Orders */}
        <Link href="/admin/don-hang?status=PENDING" className="block">
          <Card className="h-full border border-slate-200 bg-white ring-0 transition-all duration-150 hover:border-blue-300 hover:shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-slate-500">
                Đơn hàng chờ xử lý
              </CardTitle>
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                PENDING
              </span>
            </CardHeader>
            <CardContent>
              {summaryQuery.isLoading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {summary?.pending_orders_count ?? 0}
                  </p>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <Clock className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                </div>
              )}
              <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-blue-600">
                <span>Xử lý ngay</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </p>
            </CardContent>
          </Card>
        </Link>

        {/* KPI 3: Active Products */}
        <Link href="/admin/san-pham" className="block">
          <Card className="h-full border border-slate-200 bg-white ring-0 transition-all duration-150 hover:border-blue-300 hover:shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-slate-500">
                Sản phẩm đang kinh doanh
              </CardTitle>
            </CardHeader>
            <CardContent>
              {summaryQuery.isLoading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {summary?.active_products_count ?? 0}
                  </p>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <PackageCheck className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                </div>
              )}
              <p className="mt-1.5 text-xs text-slate-500">
                Đang hiển thị trên cửa hàng
              </p>
            </CardContent>
          </Card>
        </Link>

        {/* KPI 4: Low Stock Variants */}
        <Card className="border border-slate-200 bg-white ring-0">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-slate-500">
              Biến thể sắp hết hàng
            </CardTitle>
            {(summary?.low_stock_variants_count ?? 0) > 0 && (
              <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                Cần nhập kho
              </span>
            )}
          </CardHeader>
          <CardContent>
            {summaryQuery.isLoading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <div className="flex items-center justify-between gap-2">
                <p className="text-2xl font-bold text-slate-900 tabular-nums">
                  {summary?.low_stock_variants_count ?? 0}
                </p>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                  <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
                </div>
              </div>
            )}
            <p className="mt-1.5 text-xs text-slate-500">
              Số lượng tồn kho còn ≤ 5
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: 60% Revenue Chart / 40% Low Stock Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Revenue Area Chart */}
        <Card className="border border-slate-200 bg-white ring-0 lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <CardTitle className="text-base font-semibold text-slate-900">
                Biểu đồ doanh thu theo ngày
              </CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                Thống kê doanh thu các đơn đã thanh toán / hoàn thành
              </p>
            </div>
            <Select
              value={chartRange}
              onValueChange={(val) => {
                if (val === "7d" || val === "30d") setChartRange(val);
              }}
            >
              <SelectTrigger
                size="sm"
                className="h-8 border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
              >
                <SelectValue>
                  {(v: string | null) =>
                    CHART_RANGE_LABELS[(v as ChartRange) || "7d"]
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="7d">7 ngày qua</SelectItem>
                <SelectItem value="30d">30 ngày qua</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="pt-4">
            {chartQuery.isLoading || !chartMounted ? (
              <Skeleton className="h-[300px] w-full rounded-lg" />
            ) : chartData.length === 0 ? (
              <div className="flex h-[300px] items-center justify-center text-sm text-slate-500">
                Chưa có dữ liệu doanh thu trong khoảng thời gian này.
              </div>
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="techSaleRevenueGradient"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#2563EB"
                          stopOpacity={0.22}
                        />
                        <stop
                          offset="95%"
                          stopColor="#2563EB"
                          stopOpacity={0.01}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#E2E8F0"
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatChartDate}
                      tick={{ fontSize: 12, fill: "#64748B" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={formatAxisVnd}
                      tick={{ fontSize: 12, fill: "#64748B" }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <Tooltip content={<RevenueTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#2563EB"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#techSaleRevenueGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Low Stock Alert Table */}
        <Card className="border border-slate-200 bg-white ring-0 lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <CardTitle className="text-base font-semibold text-slate-900">
                Cảnh báo tồn kho thấp
              </CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                Các biến thể đang bán có tồn kho ≤ 5
              </p>
            </div>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 tabular-nums">
              {lowStock.length} SKU
            </span>
          </CardHeader>
          <CardContent className="p-0">
            {lowStockQuery.isLoading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : lowStock.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <PackageCheck
                  className="mb-2 h-10 w-10 text-emerald-500"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-medium text-slate-900">
                  Tồn kho ổn định
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Không có biến thể nào sắp hết hàng.
                </p>
              </div>
            ) : (
              <div className="max-h-[332px] overflow-y-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow className="hover:bg-slate-50">
                      <TableHead className="px-4 text-xs text-slate-600">
                        Sản phẩm / SKU
                      </TableHead>
                      <TableHead className="px-2 text-right text-xs text-slate-600">
                        Tồn
                      </TableHead>
                      <TableHead className="px-4 text-right text-xs text-slate-600">
                        Thao tác
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lowStock.map((item) => (
                      <TableRow key={item.variant_id}>
                        <TableCell className="px-4 py-2.5 whitespace-normal">
                          <p className="line-clamp-1 text-sm font-medium text-slate-900">
                            {item.product_name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-mono text-[11px] font-medium text-slate-700">
                              {item.sku}
                            </span>
                            <span>•</span>
                            <span>
                              {formatVariantLabel(
                                item.configuration,
                                item.color
                              )}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="px-2 py-2.5 text-right">
                          <span
                            className={
                              item.stock_quantity <= 0
                                ? "inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 tabular-nums"
                                : "inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 tabular-nums"
                            }
                          >
                            {item.stock_quantity}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-2.5 text-right">
                          <Button
                            variant="outline"
                            size="xs"
                            nativeButton={false}
                            render={
                              <Link href={`/admin/san-pham/${item.product_id}`} />
                            }
                            className="border-slate-200 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                          >
                            Nhập kho nhanh
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 3: 5 Latest Orders */}
      <Card className="border border-slate-200 bg-white ring-0">
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-blue-600" strokeWidth={1.75} />
            <CardTitle className="text-base font-semibold text-slate-900">
              5 đơn hàng mới nhất
            </CardTitle>
          </div>
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/admin/don-hang" />}
            className="text-blue-600 hover:bg-blue-50 hover:text-blue-700"
          >
            <span>Xem tất cả</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {recentOrdersQuery.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Chưa có đơn hàng nào.
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow className="hover:bg-slate-50">
                  <TableHead className="px-4 text-xs text-slate-600">
                    Mã đơn
                  </TableHead>
                  <TableHead className="px-4 text-xs text-slate-600">
                    Khách hàng
                  </TableHead>
                  <TableHead className="px-4 text-xs text-slate-600">
                    Ngày đặt
                  </TableHead>
                  <TableHead className="px-4 text-xs text-slate-600">
                    Thanh toán
                  </TableHead>
                  <TableHead className="px-4 text-xs text-slate-600">
                    Trạng thái
                  </TableHead>
                  <TableHead className="px-4 text-right text-xs text-slate-600">
                    Tổng tiền
                  </TableHead>
                  <TableHead className="px-4 text-right text-xs text-slate-600">
                    Chi tiết
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentOrders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {order.order_code}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="text-sm font-medium text-slate-900">
                        {order.customer_name}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {order.customer_phone}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDateTime(order.created_at)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                          {order.payment_method}
                        </span>
                        <PaymentStatusBadge status={order.payment_status} />
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <OrderStatusBadge status={order.order_status} />
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatVnd(order.total_amount)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="xs"
                        nativeButton={false}
                        render={<Link href={`/admin/don-hang/${order.id}`} />}
                        className="border-slate-200"
                      >
                        Chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

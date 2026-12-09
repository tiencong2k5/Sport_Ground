// MỤC 2 - Tính tiền bằng cách chia theo ngày và ranh giới giá; chọn quy tắc còn hiệu lực có độ ưu tiên cao nhất.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import { BadRequestException } from '@nestjs/common';
// Nạp các hàm chuyển đổi ngày/giờ Việt Nam.
import {
  MINUTES_PER_DAY,
  addDays,
  dayOfWeekOf,
  toVnParts,
} from '../common/vn-time';

// Mô tả cấu trúc PriceRuleLike để TypeScript kiểm tra cách dùng dữ liệu; không tạo bảng hoặc kiểm tra runtime.
export interface PriceRuleLike {
  // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
  dayOfWeek: number | null;
  // Mốc bắt đầu tính bằng số phút từ 00:00.
  startMinute: number;
  // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
  endMinute: number;
  // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
  pricePerHour: number;
  // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
  name: string;
  // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
  priority: number;
  // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
  status: string;
  // Ngày bắt đầu hiệu lực, null nghĩa là không giới hạn phía đầu.
  effectiveFrom: string | null;
  // Ngày cuối còn hiệu lực, null nghĩa là không giới hạn phía cuối.
  effectiveTo: string | null;
}

// Mô tả cấu trúc PriceSegment để TypeScript kiểm tra cách dùng dữ liệu; không tạo bảng hoặc kiểm tra runtime.
export interface PriceSegment {
  // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
  date: string;
  // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
  dayOfWeek: number;
  // Mốc bắt đầu tính bằng số phút từ 00:00.
  startMinute: number;
  // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
  endMinute: number;
  // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
  pricePerHour: number;
  // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
  name: string;
  // Tiền của đoạn: đơn giá mỗi giờ nhân số phút rồi chia 60.
  amount: number;
}

// Mô tả cấu trúc PriceQuote để TypeScript kiểm tra cách dùng dữ liệu; không tạo bảng hoặc kiểm tra runtime.
export interface PriceQuote {
  // Tổng giá trị đơn hoặc báo giá; không đồng nghĩa với số tiền đã thanh toán.
  totalPrice: number;
  // Danh sách đoạn thời gian kèm đơn giá và số tiền dùng giải thích tổng báo giá.
  segments: PriceSegment[];
}

// Chia khoảng tính tiền theo từng ngày Việt Nam, tính các đoạn giá rồi cộng và làm tròn đến hai chữ số thập phân.
export function calculatePrice(
  rules: PriceRuleLike[],
  // Thời điểm bắt đầu của khoảng thời gian.
  startAt: Date,
  // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
  endAt: Date,
): PriceQuote {
  // Mảng tích lũy các đoạn tính tiền qua nhiều ngày.
  const segments: PriceSegment[] = [];
  // Bộ tính giá thuần trả 0 cho khoảng rỗng/ngược; lớp service có thể chặn đầu vào này trước.
  if (endAt <= startAt) return { totalPrice: 0, segments };

  // Tách thời điểm bắt đầu thành ngày, thứ và phút theo giờ Việt Nam.
  const start = toVnParts(startAt);
  // Tách thời điểm kết thúc thành ngày, thứ và phút theo giờ Việt Nam.
  const end = toVnParts(endAt);
  // Ngày đang xét theo dạng YYYY-MM-DD, hoặc Date trung gian khi đổi giờ.
  let date = start.date;
  // Mốc bắt đầu của phần thời gian còn lại trong ngày đang tính.
  let fromMinute = start.minute;

  // Tính lần lượt các ngày; điều kiện isLastDay bên trong sẽ kết thúc vòng lặp.
  while (true) {
    // Kiểm tra đã tới ngày chứa mốc kết thúc hay chưa.
    const isLastDay = date === end.date;
    // Mốc kết thúc trong ngày hiện tại; ngày trung gian dùng 1440 phút.
    const toMinute = isLastDay ? end.minute : MINUTES_PER_DAY;
    // Chỉ tính đoạn có thời lượng dương, tránh cộng một đoạn rỗng ở mốc nửa đêm.
    if (toMinute > fromMinute) {
      // Thêm các đoạn tính giá của ngày hiện tại vào kết quả chung bằng cú pháp trải mảng.
      segments.push(
        ...priceDay(date, dayOfWeekOf(date), fromMinute, toMinute, rules),
      );
    }
    // Đã tính xong ngày chứa mốc kết thúc thì thoát vòng lặp, tránh cộng sang ngày kế.
    if (isLastDay) break;
    // Chuyển sang ngày tiếp theo theo lịch Việt Nam.
    date = addDays(date, 1);
    // Ngày kế tiếp bắt đầu tính từ 00:00.
    fromMinute = 0;
  }

  // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
  return {
    // Cộng tiền tất cả đoạn rồi làm tròn đến hai chữ số thập phân.
    totalPrice: Math.round(segments.reduce((sum, segment) => sum + segment.amount, 0) * 100) / 100,
    // Danh sách đoạn thời gian kèm đơn giá và số tiền dùng giải thích tổng báo giá.
    segments,
  };
}

// Lọc quy tắc theo thứ/ngày hiệu lực; cắt tại mốc đổi giá và chọn ưu tiên cao nhất, ưu tiên quy tắc có thứ cụ thể khi hòa.
function priceDay(
  // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
  date: string,
  // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
  dayOfWeek: number,
  fromMinute: number,
  toMinute: number,
  rules: PriceRuleLike[],
): PriceSegment[] {
  // Chỉ giữ quy tắc ACTIVE, phù hợp thứ và còn hiệu lực vào ngày đang tính.
  const dayRules = rules.filter(
    (rule) =>
      rule.status === 'ACTIVE' &&
      (rule.dayOfWeek === null || rule.dayOfWeek === dayOfWeek) &&
      (!rule.effectiveFrom || rule.effectiveFrom <= date) &&
      (!rule.effectiveTo || rule.effectiveTo >= date),
  );
  // Set chứa mốc đầu/cuối và ranh giới đổi giá, không lặp cùng một mốc.
  const cuts = new Set<number>([fromMinute, toMinute]);
  // Duyệt từng phần tử trong danh sách để kiểm tra hoặc xử lý theo cùng quy tắc.
  for (const rule of dayRules) {
    // Thêm mốc bắt đầu của quy tắc nếu nằm bên trong khoảng cần tính.
    if (rule.startMinute > fromMinute && rule.startMinute < toMinute) cuts.add(rule.startMinute);
    // Thêm mốc kết thúc của quy tắc nếu nằm bên trong khoảng cần tính.
    if (rule.endMinute > fromMinute && rule.endMinute < toMinute) cuts.add(rule.endMinute);
  }

  // Sắp các mốc cắt tăng dần để tạo các đoạn liên tiếp.
  const points = [...cuts].sort((a, b) => a - b);
  // Mảng hoặc kết quả tích lũy của hàm hiện tại.
  const result: PriceSegment[] = [];
  // Duyệt từng cặp mốc cắt liên tiếp để tính giá từng đoạn.
  for (let index = 0; index < points.length - 1; index += 1) {
    // Mốc đầu của một đoạn giữa hai ranh giới giá liên tiếp.
    const segStart = points[index];
    // Mốc cuối của đoạn đang tính giá.
    const segEnd = points[index + 1];
    // Quy tắc giá đang xét/chọn; khi chọn đoạn sẽ ưu tiên priority cao và thứ cụ thể nếu cùng priority.
    const rule = dayRules
      .filter((candidate) => candidate.startMinute <= segStart && segEnd <= candidate.endMinute)
      .sort((a, b) => b.priority - a.priority || Number(b.dayOfWeek !== null) - Number(a.dayOfWeek !== null))[0];
    // Không có quy tắc phủ đoạn này thì báo thiếu giá; không tự gán giá 0.
    if (!rule) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException(
        `Chưa cấu hình giá sân cho ${date}, phút ${segStart}–${segEnd}`,
      );
    }
    // Tính tiền tỷ lệ theo phút: giá giờ nhân thời lượng rồi chia 60.
    const amount = (rule.pricePerHour * (segEnd - segStart)) / 60;
    // Đoạn giá ngay trước để gộp khi liền nhau và cùng tên/mức giá.
    const previous = result[result.length - 1];
    // Gộp vào đoạn trước khi liền thời gian, cùng mức giá và cùng tên quy tắc.
    if (
      previous &&
      previous.endMinute === segStart &&
      previous.pricePerHour === rule.pricePerHour &&
      previous.name === rule.name
    ) {
      // Kéo dài đoạn trước đến mốc cuối mới vì mức giá và nhãn không đổi.
      previous.endMinute = segEnd;
      // Cộng tiền đoạn vừa tính vào đoạn trước đã gộp.
      previous.amount += amount;
      continue;
    }
    // Thêm phần tử vừa xử lý vào danh sách kết quả, giữ nguyên thứ tự duyệt.
    result.push({
      // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
      date,
      // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
      dayOfWeek,
      // Mốc bắt đầu tính bằng số phút từ 00:00.
      startMinute: segStart,
      // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
      endMinute: segEnd,
      // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
      pricePerHour: rule.pricePerHour,
      // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
      name: rule.name,
      // Tiền của đoạn: đơn giá mỗi giờ nhân số phút rồi chia 60.
      amount,
    });
  }
  // Trả danh sách kết quả đã tích lũy sau khi xử lý xong vòng lặp.
  return result;
}

// Lấy phần giờ và phút UTC từ Date do Prisma trả về, quy đổi thành số phút từ 00:00.
export function timeToMinute(time: Date): number {
  return time.getUTCHours() * 60 + time.getUTCMinutes();
}

// Đổi giờ kết thúc sang phút; quy ước kết thúc 00:00 là cuối ngày, tức 1440 phút.
export function timeRangeEndMinute(endTime: Date): number {
  // Mốc cuối tính bằng phút; ở hàm kiểm tra có thể dùng -1 để đánh dấu khoảng vượt ngày không hợp lệ.
  const endMinute = timeToMinute(endTime);
  return endMinute === 0 ? MINUTES_PER_DAY : endMinute;
}

// Đổi phút thành đối tượng Date có phần giờ UTC để ghi vào cột TIME của PostgreSQL.
export function minuteToTime(minute: number): Date {
  // Đối tượng Date trung gian dùng ghi cột TIME.
  const time = new Date(0);
  // Gán giờ/phút bằng UTC; Math.floor lấy giờ, phép % lấy phút lẻ, giây và mili giây đặt bằng 0.
  time.setUTCHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return time;
}

// Trả thông báo lỗi đầu tiên nếu giờ/giá/thứ sai hoặc hai quy tắc cùng thứ và priority chồng cả giờ lẫn ngày hiệu lực.
export function findPriceRuleError(rules: PriceRuleLike[]): string | null {
  // Duyệt từng phần tử trong danh sách để kiểm tra hoặc xử lý theo cùng quy tắc.
  for (const rule of rules) {
    // Giờ phải là phút nguyên, trong ngày và chia hết cho bước 30 phút.
    if (
      !Number.isInteger(rule.startMinute) ||
      !Number.isInteger(rule.endMinute) ||
      rule.startMinute < 0 ||
      rule.endMinute > MINUTES_PER_DAY ||
      rule.startMinute % 30 !== 0 ||
      rule.endMinute % 30 !== 0
    ) {
      return 'Giờ bắt đầu/kết thúc của khung giá phải là bội số của 30 phút';
    }
    // Mỗi khung giá phải có giờ kết thúc sau giờ bắt đầu.
    if (rule.endMinute <= rule.startMinute) {
      return 'Giờ kết thúc khung giá phải sau giờ bắt đầu';
    }
    // Không chấp nhận mức giá âm.
    if (rule.pricePerHour < 0) return 'Giá theo giờ không được âm';
    // Nếu quy tắc chỉ định thứ thì thứ phải thuộc 0–6.
    if (rule.dayOfWeek !== null && (rule.dayOfWeek < 0 || rule.dayOfWeek > 6)) {
      return 'dayOfWeek phải nằm trong khoảng 0–6';
    }
  }
  // So sánh từng cặp quy tắc, tránh tự so cùng phần tử và tránh so lại một cặp hai lần.
  for (let index = 0; index < rules.length; index += 1) {
    // So sánh từng cặp quy tắc, tránh tự so cùng phần tử và tránh so lại một cặp hai lần.
    for (let nextIndex = index + 1; nextIndex < rules.length; nextIndex += 1) {
      // Bản ghi hoặc phần tử hiện tại dùng so sánh với dữ liệu cần xử lý.
      const current = rules[index];
      // Quy tắc tiếp theo trong cặp đang kiểm tra chồng lấn.
      const next = rules[nextIndex];
      // Hai khoảng ngày hiệu lực có giao nhau; null ở đầu/cuối là không giới hạn phía đó.
      const dateRangesOverlap =
        (!current.effectiveTo || !next.effectiveFrom || current.effectiveTo >= next.effectiveFrom) &&
        (!next.effectiveTo || !current.effectiveFrom || next.effectiveTo >= current.effectiveFrom);
      // Hai quy tắc cùng thứ/priority chỉ bị chặn khi giao nhau cả ngày hiệu lực lẫn giờ áp dụng.
      if (
        current.dayOfWeek === next.dayOfWeek &&
        current.priority === next.priority &&
        dateRangesOverlap &&
        current.startMinute < next.endMinute &&
        next.startMinute < current.endMinute
      ) {
        return 'Các khung giá cùng thứ và độ ưu tiên bị chồng giờ nhau';
      }
    }
  }
  // Không có lỗi/kết quả phù hợp theo quy ước của hàm; nơi gọi xử lý giá trị null.
  return null;
}

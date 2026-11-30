export type ErrorKind = "http" | "network" | "invalid_response";

export class ApiClientError extends Error {
  readonly kind: ErrorKind;
  readonly status?: number;
  readonly code?: string;
  readonly serverMessage?: string;
  readonly userMessage: string;

  constructor(params: {
    kind: ErrorKind;
    status?: number;
    code?: string;
    serverMessage?: string;
    userMessage: string;
  }) {
    super(params.userMessage);
    this.name = "ApiClientError";
    this.kind = params.kind;
    this.status = params.status;
    this.code = params.code;
    this.serverMessage = params.serverMessage;
    this.userMessage = params.userMessage;
  }
}

export function mapErrorCodeToVietnamese(code?: string): string {
  switch (code) {
    case "GAME_NOT_FOUND":
      return "Phiên chơi đã hết hạn hoặc máy chủ vừa khởi động lại. Hãy tạo ván mới.";
    case "STALE_REVISION":
      return "Dữ liệu ván cờ đã thay đổi trên máy chủ. Đã đồng bộ lại trạng thái mới nhất.";
    case "WRONG_TURN":
      return "Hiện không phải lượt để thực hiện thao tác này.";
    case "CELL_OCCUPIED":
      return "Ô này đã có quân. Vui lòng chọn ô trống khác.";
    case "SEARCH_NOT_READY":
      return "Cần hoàn tất ít nhất một vòng tìm kiếm (qua pha Backpropagation) trước khi cho AI đánh.";
    case "ITERATION_LIMIT":
      return "Đã đạt hoặc vượt giới hạn 1.000 vòng tìm kiếm cho lượt AI này.";
    case "INVALID_REQUEST":
      return "Thao tác hoặc dữ liệu gửi lên chưa hợp lệ.";
    case "SESSION_CAPACITY":
      return "Máy chủ đang đầy phiên chơi. Vui lòng thử lại sau.";
    default:
      return "Đã xảy ra lỗi từ máy chủ khi xử lý yêu cầu.";
  }
}

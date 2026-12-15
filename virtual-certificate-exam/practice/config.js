/*
 * config.js — cấu hình theo nơi triển khai.
 *
 * - Trong repo virtual_certificate_exam (chạy local): đọc đề từ manifest data/exams.json -> ../exams/*.json
 * - Bản deploy trên datle2225.github.io: KHÔNG có thư mục exams (đề nằm trong repo private),
 *   nên đặt localManifest = null và lấy đề qua GitHub API + token (giống app gốc).
 */
window.VCE_CONFIG = {
  // Đường dẫn manifest đề có sẵn; null = không dùng nguồn local
  localManifest: null,
  // Giá trị điền sẵn cho form "Kết nối GitHub"
  github: { owner: 'datle2225', repo: 'virtual_certificate_exam', branch: 'main', path: 'exams' },
};

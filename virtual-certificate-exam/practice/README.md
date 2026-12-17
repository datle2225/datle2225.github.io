# practice/ — Web ôn thi chứng chỉ giao diện Pearson VUE

Bản giao diện mới, nằm riêng trong thư mục này. App gốc ở root (`/index.html`) **không bị thay đổi** và vẫn chạy như cũ.

Thuần HTML/CSS/JS, không cần build, không phụ thuộc thư viện ngoài.

## Chạy

Trình duyệt chặn `fetch` khi mở bằng `file://`, nên cần một web server tĩnh **ở thư mục gốc repo**:

```bash
python3 -m http.server 8000
```

Mở <http://localhost:8000/practice/>. Cũng chạy được trên GitHub Pages hoặc bất kỳ static hosting nào.

## Các trang

| Trang | File | Mô tả |
|---|---|---|
| Chọn chứng chỉ | `index.html` | Danh sách đề, tìm kiếm (`/`), tiến độ đã luyện, điểm cao nhất, số câu đang sai, tiếp tục bài dở, nhập đề từ file JSON, lấy đề từ GitHub |
| Cài đặt ôn luyện | `setup.html?exam=<id>` | Chế độ **Luyện tập** / **Thi thử**; chọn câu: ngẫu nhiên N câu, theo khoảng, danh sách (`1, 5, 12-20`), câu đang sai, câu chưa làm; lọc theo chủ đề (tags); tính giờ; đảo câu/đáp án; chấm ngay; điểm đạt; lịch sử |
| Làm bài | `exam.html` | Giao diện kiểu Pearson VUE: title bar (Time Remaining, `x of y`), Flag for Review, Previous/Next, **Review Screen** (Review All / Review Incomplete / Review Flagged / End Review, trạng thái Incomplete/Unseen, bấm cờ để flag) |
| Báo cáo điểm | `result.html?attempt=<id>` | Score Report thang 1000, PASS/FAIL, kết quả theo chủ đề, bảng từng câu (lọc Sai/Đúng/Chưa trả lời/Flagged), xem lại đáp án + giải thích, làm lại câu sai |

### Phím tắt khi làm bài

`Alt+N` Next · `Alt+P` Previous · `Alt+F` Flag for Review · `Alt+V` Review Screen · `Alt+S`/`Alt+H` hiện/ẩn đáp án (Luyện tập) · `A`–`H` hoặc `1`–`9` chọn đáp án · `←`/`→` chuyển câu.
Trên Review Screen: `Alt+A` Review All · `Alt+I` Review Incomplete · `Alt+L` Review Flagged · `Alt+E` End Review.

## Nguồn dữ liệu

Dùng chung định dạng JSON với thư mục `exams/` ở root:

```json
{
  "exam_code": "PSM",
  "exam_name": "Professional Scrum Master (PSM) - Practice",
  "pass_score": 850,
  "content": [
    {
      "question_number": "QUESTION 1",
      "question_content": "…",
      "answers_content": ["A. …", "B. …"],
      "right_answer": "B",          // nhiều đáp án: "A,C,D"
      "explanation": "…",
      "tags": ["Scrum Values"]      // tuỳ chọn, dùng cho lọc chủ đề & thống kê
    }
  ]
}
```

`pass_score` (thang 1000) là tuỳ chọn, mặc định 850.

1. **Có sẵn (local)**: đọc `practice/data/exams.json` (manifest), sau đó tải `../exams/<file>.json`.
   Khi thêm/sửa file trong `exams/`, chạy lại:
   ```bash
   node practice/tools/build-manifest.mjs
   ```
   Workflow `update-exam-manifest.yml` tự chạy lệnh này khi `exams/` thay đổi trên `main`.
2. **GitHub**: giống app gốc (USERNAME + TOKEN) — bấm nút *GitHub*, nhập owner/repo/branch/thư mục và token (fine-grained, quyền *Contents: Read-only*). Token chỉ lưu tới khi đóng tab, trừ khi bạn tick "Ghi nhớ". Đề tải về được cache trong IndexedDB.
   Mỗi lần mở trang chọn chứng chỉ, app so `sha` của từng file với bản đã cache: file nào thay đổi (vd vừa thêm câu hỏi) sẽ được tải lại tự động. Nút **Làm mới** xoá cache GitHub và tải lại toàn bộ.
3. **Nhập file JSON**: kéo thả hoặc chọn file; đề được lưu trong IndexedDB của trình duyệt.

## Lưu trữ trên trình duyệt

- `localStorage["vce.session"]`: bài đang làm (reload/đóng tab vẫn tiếp tục được; đồng hồ dừng khi rời trang).
- `localStorage["vce.history"]`: 30 lần làm gần nhất mỗi đề, dùng cho thống kê "đã luyện", "câu đang sai", "chưa làm".
- `localStorage["vce.prefs.<id>"]`: cài đặt gần nhất của từng đề.

## Cấu trúc

```
practice/
├── index.html, setup.html, exam.html, result.html
├── css/app.css        # trang chọn chứng chỉ + cài đặt
├── css/vue.css        # giao diện phòng thi Pearson VUE (làm bài, review, score report)
├── js/store.js        # tải đề (local/GitHub/import), session, lịch sử, chấm điểm
├── js/ui.js           # icon, modal, toast (catalog/setup)
├── js/vue-ui.js       # nút điều hướng, hộp thoại kiểu Pearson VUE
├── js/catalog.js, setup.js, exam.js, result.js
├── data/exams.json    # manifest sinh tự động
└── tools/build-manifest.mjs
```

## Deploy lên GitHub Pages

Bản chạy online: <https://datle2225.github.io/virtual-certificate-exam/practice/>

- Repo `datle2225.github.io` chứa bản copy của thư mục này ở `virtual-certificate-exam/practice/`, **không** có thư mục đề (đề vẫn nằm trong repo private này).
- `config.js` bên Pages đặt `localManifest: null`, nên trang sẽ hiện ô **Kết nối kho đề**: nhập GitHub token (fine-grained, chỉ repo `virtual_certificate_exam`, quyền *Contents: Read-only*) để tải danh sách đề qua GitHub API, giống cách app gốc hỏi USERNAME/TOKEN.
- Workflow `.github/workflows/sync-practice-to-pages.yml` tự copy `practice/` sang repo Pages mỗi khi `main` có thay đổi trong `practice/` (có thể chạy tay ở tab *Actions*). Nó cần secret **`PAGES_DEPLOY_TOKEN`**: fine-grained PAT chỉ cho repo `datle2225/datle2225.github.io`, quyền *Contents: Read and write*.

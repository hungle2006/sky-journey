# Sky Journey — Blender Studio

Pipeline dựng tài nguyên 3D miễn phí bằng Blender thật trên GitHub Actions. Không dùng fal hoặc API trả phí.

## Chạy trên GitHub

1. Mở [Actions](https://github.com/hungle2006/sky-journey/actions).
2. Chọn **Blender Studio / build assets**, rồi **Run workflow**.
3. Chọn preview (nhanh) hoặc studio (ảnh lớn hơn).
4. Sau khi job xanh, tải artifact **sky-journey-assets**.

Workflow cũng chạy khi có thay đổi mã Blender trên main. Runner Ubuntu tiêu chuẩn, CPU, giới hạn mỗi job 35 phút. Không dùng runner trả phí, không cần secret. Kết quả lưu 7 ngày.

## Kết quả

- aircraft.glb: mô hình máy bay, vật liệu PBR, không chứa môi trường.
- sky-journey.blend: cảnh hoàn chỉnh, camera, ánh sáng, mây.
- exterior.png: ảnh render Cycles.
- manifest.json: thống kê hình học và phiên bản Blender.
- checks.json: kiểm tra cấu trúc GLB, PNG và file Blender.
- SHA256SUMS: checksum tệp.

Đây là máy bay hư cấu lấy cảm hứng từ máy bay thân hẹp, không phải bản sao kỹ thuật của A320. Toàn bộ hình học được dựng thủ tục bằng Blender Python, không sử dụng texture/mô hình thương mại. Tỉ lệ gần đúng, không phải mô phỏng kỹ thuật hàng không.

## Chạy local

Cài Blender 4.x, sau đó ở thư mục repo:

```sh
blender -b -t 4 --python-exit-code 1 --python blender/build.py
python3 tests/validate.py
```

Đặt SKY_QUALITY=studio để render 1280x800, 64 samples; mặc định preview 768x480, 24 samples. Output nằm trong output/ (không commit tệp lớn). GLB có thể nhập vào Blender hoặc Three.js GLTFLoader. Chưa tích hợp vào game web và chưa triển khai Cloudflare.

## Lộ trình
- [x] Mã pipeline và cảnh ngoại thất
- [x] Xác nhận lần chạy đầu thành công, xem ảnh và chỉnh đồ họa
- [ ] Cabin, cockpit, càng đáp, flap và animation riêng
- [ ] Địa hình địa lý, viewer Three.js và tích hợp Sky Journey

## Runtime compatibility
CI prefers official Blender 4.5.3 LTS (SHA256 verified) and falls back to Ubuntu Blender if download fails. A real 64x64 Cycles render and GLB export are required before building. If denoising is unsupported, CI renders without it using more samples. Partial assets are uploaded for diagnostics on failure.

## Atlas Studio 4.0 alpha
See [ROADMAP.md](ROADMAP.md). Artifact includes exterior and rear renders, cabin and cockpit scenes, and a self-contained Three.js site in `site/`. To play locally extract the artifact, open a terminal in the extracted folder and run `python -m http.server 8000 --directory site`, then visit http://localhost:8000. Do not open index.html via file://. Requires WebGL 2. All flight data is simulated. No Cloudflare deployment yet.

## 4.1A Cinematic Realism
See [iteration notes](docs/4.1A.md). The CI artifact adds six exterior views and two close-ups, embedded panel roughness and an analytic sky/IBL in the web game. Original procedural assets, no paid API. Visual acceptance and real-device performance remain pending.

## 4.3 Living World
See [docs/4.3.md](docs/4.3.md). Adds a fictional Blender airport and procedural world profiles linked to flight phases. The scenery is not real airport/terrain data.

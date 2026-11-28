# Sky Journey 4.1–5.0 | Cinematic Realism — kế hoạch kỹ thuật
Ngày nghiên cứu: 2026-11-28. Baseline: commit 80057a4, Actions run 46160984706.
Phạm vi: kế hoạch, chưa thay đổi mã thực thi. Web game độc lập, không dùng fal trả phí. Không cam kết chất lượng ngang simulator AAA trên mobile.

## 1. Bằng chứng và nguyên tắc
- 4 render Blender và 4 ảnh Chromium của run trên đã được xem. Exterior: mây xám, rời rạc và livery phẳng; cabin: ghế, trần và thành khoang dạng khối, cửa sổ ít nổi bật; cockpit: màn hình lặp và không có cảnh ngoài kính; web: ánh sáng phẳng, nền đơn sắc; mobile: bảng điều khiển dài.
- blender/build.py: mat() chỉ thiết lập màu, metallic, roughness; 52 ellipsoid volume phân bố ngẫu nhiên.
- blender/interiors.py: nội thất chủ yếu box() và bevel; màn hình dựng bằng hình khối/text tĩnh.
- game/game.js: 100 sprite mây, nền màu cố định, ánh sáng hemisphere/sun, không environment map; cloudGroup chỉ hiện ngoại thất; camera nội thất cố định; progress phụ thuộc dt và không có tọa độ địa lý.
- tests/web-smoke.cjs: kiểm tra tải mô hình, camera, pause, overflow, lỗi JS; chưa đo chất lượng thẩm mỹ, FPS thiết bị thật, hồi phục WebGL.
- Giữ mô hình 4.0 làm baseline; phân nhánh cho 4.1, render A/B cùng camera, chỉ merge khi kiểm thử đạt và review ảnh thật. Không thay toàn bộ game cùng lúc.
- Chọn một máy bay thân hẹp hư cấu thống nhất ngoại thất/nội thất; dùng tài liệu kích thước tham chiếu, không sao chép logo hay asset thương mại. Nếu thử asset miễn phí, lưu license từng asset và kiểm tra khả năng tái phân phối; ưu tiên CC0/CC BY. Không mặc định mọi asset FlightGear được dùng tùy ý.
- Thiết lập manifest: source URL, author, license, version, hash, kích thước, LOD, texture, bounds, pivot, clip. GitHub Public: tuyệt đối không commit secrets.

## 2. Backlog chi tiết
P0 = chặn chất lượng/hoạt động; P1 = chất lượng quan trọng; P2 = mở rộng sau khi lõi đạt.
Mọi mục dưới đây là chưa thực hiện.

| ID | Mức | Element | Việc sửa | Nghiệm thu |
|---|---|---|---|---|
| A01 | P0 | Tỉ lệ thân/cánh | Bản vẽ top/side/front, kiểm tra bounding box, mũi và đuôi spline | Sai lệch tỉ lệ chính so với thiết kế đã chọn <=2%; 6 góc không méo |
| A02 | P0 | Da thân | Mesh liên tục, normals, bevel, vòng nối và UV | Không lỗ/normal ngược ở bề mặt kín; không gãy highlight |
| A03 | P0 | Kính lái | Tách khung/kính, bám spline, phản xạ, vật liệu tối | Không nổi khỏi thân hoặc xuyên mesh ở 3 góc cận |
| A04 | P1 | Cửa sổ | Dùng mẫu oval instanced, gioăng, hàng thẳng và cùng cao độ | Không trùng cửa thoát hiểm; spacing nhất quán |
| A05 | P1 | Cửa ra vào | Đường viền, tay nắm, bản lề, decal | Nằm đúng mặt thân; không z-fighting |
| A06 | P0 | Cánh | Tiết diện, taper, sweep, dihedral, root fairing, winglet hai bên | Đối xứng ngoài chi tiết có chủ đích; 3 góc không giao sai |
| A07 | P1 | Flap/slat/aileron | Tách mesh và pivot, vạch khe nhỏ, chuyển trạng thái | Animation 0/50/100%, không xuyên cánh |
| A08 | P0 | Động cơ | Nacelle rỗng thực, lip, duct, pylon, spinner và fan blade cong | Nhìn xuyên cửa hút đúng chiều sâu, hai động cơ cân đối |
| A09 | P1 | Đuôi | Rudder/elevator, đường phân mảng, pivot | Điều khiển có phản ứng, không hở khe quá mức |
| A10 | P1 | Càng đáp | Trụ, bánh, khoang, cửa càng, tư thế thu/mở | Chạm mặt đất khi đỗ; không xuyên thân ở trạng thái thu |
| A11 | P1 | Chi tiết nhỏ | Đèn nav/strobe/beacon, antenna, panel lines, decal hãng hư cấu | Hiện ở cận cảnh, không alias mạnh; đúng vị trí thiết kế |
| A12 | P0 | Vật liệu exterior | UV; base color, roughness, normal, AO; paint dielectric, kim loại thật ở phần cần thiết | Ảnh test vật liệu daylight/sunset/night, web phản xạ tương thích |
| B01 | P0 | Bầu trời | Tách sky radiance và background, gradient/haze theo góc mặt trời | Không nền đen/xám phẳng; horizon liền mạch |
| B02 | P0 | Mây Cycles | 3D noise nhiều tần số, field mật độ theo chiều cao, cụm nhiều lobe và không lặp dạng đĩa | Render trên/dưới mây, 3 góc, không cụm dẹt lặp lại |
| B03 | P0 | Mây web | Thử cloud atlas bake có alpha/depth fade + parallax; High thử raymarch giới hạn vùng | Không billboard quay lộ cạnh, không flicker, đạt budget FPS |
| B04 | P0 | HDRI/IBL | Dùng HDRI CC0, PMREM trong Three.js, cùng hướng key light với Blender | Thân sáng có highlight; vật liệu không phẳng |
| B05 | P0 | Color management | Base color sRGB, data map linear; AgX reference; cân chỉnh tone mapping/exposure web | So sánh A/B 3 preset, không cháy trắng hoặc đen bệt |
| B06 | P1 | Ánh sáng | Sun/sky, shadow mềm, contact shadows hoặc baked AO | Có cảm giác khối, không bóng sai hướng |
| B07 | P1 | Thời tiết | Preset clear/cloudy/rain/fog/snow theo ngữ cảnh, blend mượt | Transition liên tục, pause dừng môi trường |
| B08 | P1 | Ngày đêm | Clock game, mặt trời/ánh sáng cabin, sao đơn giản | Không nhảy màu đột ngột; 4 preset rõ rệt |
| B09 | P1 | Chuyển động mây | Wind field có seed, world-space, wrap vùng khuất | Video 30s không giật hoặc teleport trước camera |
| C01 | P0 | Shell cabin | Dựng cross-section cong, trần và vách nối liền; đồng bộ quy mô với exterior | Không góc hộp gắt hoặc khe ngoài ý muốn |
| C02 | P0 | Cửa sổ cabin | Boolean hoặc topology có khung bo tròn, lớp kính, rèm | Thấy cảnh động ngoài kính ở góc hành khách |
| C03 | P0 | Ghế | Cushion contour, tựa cong, headrest, tay vịn, chân ghế | Cận cảnh không giống hộp; các ghế không va nhau |
| C04 | P1 | Vải ghế | UV woven normal/roughness, đường may, piping | Nhìn rõ cận cảnh, không moiré ở xa |
| C05 | P1 | Lưng ghế | Bàn gập, túi ghế, màn hình/khay, số ghế | Bàn có pivot, mở/đóng không xuyên ghế |
| C06 | P1 | Khoang hành lý | Shell cong, khe cửa, chốt, panel dọc | Nhịp panel đều, không xuyên trần |
| C07 | P1 | Panel trần | Đèn đọc, nút gọi, lỗ gió, loa, biển chỉ dẫn | Chi tiết thấy ở ảnh cận, LOD hợp lý |
| C08 | P1 | Sàn | Carpet tile/UV, nẹp, thảm lối đi | Không lặp texture dễ nhận thấy |
| C09 | P1 | Chiếu sáng | Baked lightmap/AO, đèn hắt và ánh cửa sổ | Blender và web không chênh sáng quá lớn |
| C10 | P0 | Góc ghế | Camera 1.15–1.30m trên sàn, seat anchor và look limits | Thấy cửa sổ/cánh, không xuyên ghế/vách |
| C11 | P2 | Tương tác | Chọn ghế, rèm, đèn đọc, bàn gập | Trạng thái có lưu; điều khiển cảm ứng hoạt động |
| D01 | P0 | Shell cockpit | Khung kính nhiều panel, kính đúng form, glare shield | Từ mắt phi công thấy chân trời, không kính vuông như phòng |
| D02 | P0 | Bảng thiết bị | Dựng phân vùng main panel, center pedestal, overhead | Bố cục nhất quán với loại máy bay hư cấu |
| D03 | P0 | Màn hình | PFD/ND/engine display riêng bằng CanvasTexture hoặc SVG; dữ liệu từ flight state | Tốc độ/độ cao/hướng cập nhật, chữ rõ, không lặp màn hình |
| D04 | P1 | Công tắc | Knob, rotary, toggle, label, hit area | Không nút giả được trình bày như hoạt động; nút đã nối state kiểm thử |
| D05 | P1 | Cần lái/ga | Mesh riêng, pivot, feedback throttle/roll | Đồng bộ HUD và điều khiển |
| D06 | P1 | Ghế phi công | Cushion, harness, rails, armrests | Cận cảnh có chi tiết, vị trí không che tầm nhìn |
| D07 | P0 | Góc nhìn cockpit | Camera pilot-eye thay vì nhìn sau ghế; giới hạn pan/tilt | Nhìn màn hình và chân trời; không clipping |
| D08 | P1 | Đèn ban đêm | Emissive màn hình, backlight dimmer, reflection hạn chế | Đọc được chữ, không glow quá mức |
| E01 | P0 | State chuyến bay | FSM gate/taxi/takeoff/climb/cruise/descent/landing/arrival; pause/reset | Không nhảy trạng thái; test transition và resume |
| E02 | P0 | Vật lý arcade | dt ổn định, speed/altitude/heading có giới hạn và smoothing | 30/60Hz cho kết quả tương đương; không NaN; không tuyên bố FDM thật |
| E03 | P0 | Route | Tọa độ WGS84, great-circle, distance và ETA theo game speed | Start/end đúng sân bay, monotonic progress; test date line |
| E04 | P1 | Manual | Pitch/roll/throttle, yaw và heading thực sự tác động mô phỏng | Input thay đổi state; auto giữ tuyến; không chỉ làm xoay model |
| E05 | P1 | Aircraft rig | Fan, flap, gear, elevator, rudder và wing flex nhẹ | State đồng bộ; animation độc lập và không xuyên |
| E06 | P0 | Camera | Orbit, chase, wing, window, pilot, free look giới hạn | Transition mượt; không nhảy qua thân hoặc đổi vị trí sai |
| E07 | P1 | Audio | Tiếng động cơ/gió theo state, loop crossfade, user gesture | Không autoplay trái phép, không ngắt/clip; mute hoạt động |
| F01 | P0 | Bản đồ | Natural Earth globe/map + OurAirports data, tuyến 6 điểm | Mã sân bay, lat/lon hợp lệ; attribution đúng |
| F02 | P1 | Địa hình | Thử DEM GLO-30/GLO-90 vùng Đà Nẵng và Tokyo, tile LOD | Heightmap có scale, không seam, license notice; không giả ảnh vệ tinh |
| F03 | P1 | Nước | Coast mask, biển/sông, phản xạ sóng đơn giản | Không đất/nước giao sai ở vùng thử |
| F04 | P1 | Sân bay | Layout từ dữ liệu được phép, runway/taxi/terminal, lights | Cất/hạ cánh nối với route và sân bay; mô phỏng giải trí |
| F05 | P2 | Thành phố | OSM footprint nếu phù hợp ODbL; landmark tự dựng/được cấp phép | Không dùng tile server công cộng tải hàng loạt; nguồn ghi rõ |
| F06 | P2 | 6 vùng | DAD/NRT trước; CDG/ZRH/JFK/OSL sau khi 2 vùng đạt | Cảnh có đặc trưng riêng; không copy-paste |
| G01 | P0 | Layout | Desktop viewport ưu tiên; flight HUD gọn; mobile bottom sheet | 390x844 và 320x568 không tràn ngang, nút chính trong vùng thấy |
| G02 | P0 | Design system | Font tiếng Việt, spacing 4/8, color contrast, focus, component states | Không lỗi dấu, kiểm tra contrast và keyboard |
| G03 | P1 | Route selector | Search, code/city/country, thông tin chuyến, disable invalid | Không chọn trùng điểm; lỗi rõ |
| G04 | P1 | Camera controls | Compact camera picker, full screen, touch drag/zoom | Dùng được một tay; không xung đột scroll |
| G05 | P1 | Loading | Progress theo asset, retry, WebGL unavailable/context-lost | Không màn hình đen im lặng; fallback render preview |
| G06 | P1 | Passport | Dấu mộc theo arrival, versioned storage, dedupe | Reload còn dữ liệu, không cấp mộc khi hủy chuyến |
| H01 | P0 | Asset pipeline | Separate source .blend, export GLB LOD, bake textures, manifest/license | Validator, file hashes, import/export pass |
| H02 | P0 | Draw calls | Merge tĩnh theo material, instance ghế/đèn/mây, lazy load từng scene | Mục tiêu mobile <=150 draw calls/300k triangles visible; đo thực tế |
| H03 | P1 | Compression | KTX2 texture, Meshopt/Draco chỉ khi loader/decoder pass | So sánh size và hình ảnh; giữ GLB raw fallback |
| H04 | P0 | Performance | Low/Medium/High, DPR cap, dynamic resolution, dispose model/texture | Mục tiêu 30 FPS mobile phù hợp WebGL2, 60 FPS laptop phổ thông; đo thiết bị thật |
| H05 | P0 | Visual QA | 6 góc exterior + 4 macro + 4 cabin + 4 cockpit; web snapshots 3 kích thước | Review ảnh A/B thủ công, regression có baseline được duyệt |
| H06 | P0 | Functional QA | Route completion, restart, pause, controls, resize, camera, storage, context recovery | 0 lỗi JS nghiêm trọng; all critical tests pass |
| H07 | P1 | CI | Cache Blender archive đã kiểm hash; split job theo asset; preview/studio | Tái lập được; log rõ; artifacts và partial failure diagnostics |
| H08 | P1 | Deploy | Static site riêng; cache hashed GLB, rollback, no secrets | Preview hoạt động trước khi public release; không đụng Chill Study |

## 3. Thứ tự thực thi
- 4.1A (P0): baseline + A/B test A01–A03,A06,A08,A12,B01–B06,B03/H05. Chọn một tài nguyên máy bay chất lượng cao nếu quyền cho phép, nếu không giữ procedural cải tiến. Render daylight/sunset/night, 6 góc, cùng camera trước/sau. Dừng nếu silhouette/material chưa đạt.
- 4.1B: C01–C10, D01–D08, E06, H02; hoàn thiện cửa sổ ghế và góc pilot-eye. Không phát triển quốc gia khi 3 góc nhìn chưa đồng bộ.
- 4.2: E01–E07, F01, G01–G06. Một tuyến DAD–NRT thử nghiệm có trạng thái và bản đồ; mở rộng sau test.
- 4.3: F02–F04, B07–B09, A07/A09–A11/E05. Địa hình/sân bay và animation.
- 4.4: F05/F06 và C11; tối ưu H01–H07, QA thiết bị thật.
- 5.0: H08; triển khai độc lập Cloudflare, chỉ sau khi visual và gameplay pass.
Không có ngày hứa hoàn thành; mỗi đợt chạy là một lần thực thi độc lập và review kết quả.

## 4. Chỉ tiêu đề xuất (chưa đo, điều chỉnh sau benchmark)
- Điểm review thẩm mỹ 1–5 cho silhouette, vật liệu, ánh sáng, môi trường, nội thất, motion. Mỗi nhóm ít nhất 4/5 trước release, không có lỗi blocker.
- Chỉ tiêu gói tải đầu <=8 MB (compressed, không tính asset lazy load), desktop 1080p >=60 FPS mục tiêu, mobile WebGL2 tầm trung >=30 FPS mục tiêu. Đo 60 giây, frame time median/p95, memory, draw calls và triangles; Chromium SwiftShader chỉ dùng smoke, không chứng minh FPS máy thật.
- CI image 960x600 preview; studio 1440x900 hoặc cao hơn sau review. Chỉ tăng samples sau khi lighting/geometry đạt. Video kiểm tra motion 30 giây ở các góc chuẩn.
- Asset không có license rõ thì không ship. Kiểm tra đường dẫn tương đối, WebGL fallback, link/cache, tương phản và tiếng Việt.
- Không tự phát hành hoặc gắn domain khác khi chưa đạt; chi phí API trả phí = 0 cho phạm vi hiện tại; nếu dùng dịch vụ terrain hosting có quota cần xác nhận riêng.

## 5. Nguồn nghiên cứu
- Blender 4.5 LTS Principled BSDF: https://docs.blender.org/manual/en/4.5/render/shader_nodes/shader/principled.html
- Blender color management: https://docs.blender.org/manual/en/4.5/render/color_management.html
- Blender volume: https://docs.blender.org/manual/en/4.5/render/shader_nodes/shader/volume_principled.html
- Blender glTF 4.5: https://docs.blender.org/manual/en/4.5/addons/import_export/scene_gltf2.html
- Three.js material: https://threejs.org/docs/pages/MeshStandardMaterial.html
- GLTFLoader: https://threejs.org/docs/pages/GLTFLoader.html
- Instancing: https://threejs.org/docs/pages/InstancedMesh.html
- KTX2: https://threejs.org/docs/pages/KTX2Loader.html
- Poly Haven CC0: https://polyhaven.com/license
- FlightGear aircraft workflow: https://wiki.flightgear.org/Creating_an_aircraft
- Microsoft Flight Simulator reference: https://www.flightsimulator.com/microsoft-flight-simulator-2024/
- CesiumJS: https://cesium.com/platform/cesiumjs/
- Terrain: https://cesium.com/learn/cesiumjs-learn/cesiumjs-terrain/
- Natural Earth: https://www.naturalearthdata.com/about/terms-of-use/
- OurAirports: https://ourairports.com/data/
- Copernicus DEM: https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM
- OSM license: https://www.openstreetmap.org/copyright
- Playwright visual regression: https://playwright.dev/docs/test-snapshots

References establish methods and licensing frameworks, not proof that the proposed assets are already downloaded, licensed individually or visually approved.

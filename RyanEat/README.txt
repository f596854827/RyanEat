RyanEat PWA — Windows / iPhone / Android
1. 解压，VS Code → File → Open Folder，选择 RyanEat。
2. 安装 Live Server 扩展（Ritwick Dey），右键 index.html → Open with Live Server。
3. 手机安装：将文件夹内所有文件上传至 GitHub 仓库根目录（含 images），Settings → Pages → Deploy from a branch → main / root → Save。等待 HTTPS 网址生成。
4. iPhone Safari 打开网址 → 分享 → 添加到主屏幕 → 作为网页 App 打开。Android Chrome → 菜单 → 安装应用（或添加到主屏幕）。首次联网打开，等待离线缓存完成。
5. 数据存储在各自设备 IndexedDB；不上传菜品或照片，不同步。定期使用添加菜品页面的导出备份；导入会覆盖当前数据。不同网址/浏览器的数据不会自动迁移。
6. 更新代码后重新部署；如修改离线资源，可将 sw.js 中 CACHE 版本号递增。不要删除本地数据来更新。
7. 当前为从 SwiftUI 功能重新实现的 PWA，初始无菜品。没有在真实手机上验证。GitHub Pages 免费公开仓库中的代码和主题图片可被他人查看，不要上传私人备份。

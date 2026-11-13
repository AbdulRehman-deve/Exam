Add-Type -AssemblyName System.Drawing

$srcPath = "C:/Users/AYAAN/.gemini/antigravity/brain/fa89c6c5-77ee-4799-843c-66b4de1f263d/.user_uploaded/media_1794561531338_04260b61.jpg"
if (-not (Test-Path $srcPath)) {
    Write-Error "Source image not found at $srcPath"
    exit 1
}

$img = [System.Drawing.Image]::FromFile($srcPath)
Write-Host "Source Image Size: $($img.Width) x $($img.Height)"

if (-not (Test-Path "frontend/assets")) {
    New-Item -ItemType Directory -Force -Path "frontend/assets" | Out-Null
}

# 1. Full logo copies
Copy-Item $srcPath -Destination "frontend/logo.jpg" -Force
Copy-Item $srcPath -Destination "frontend/assets/logo.jpg" -Force

# 2. Save full logo as PNG
$img.Save("frontend/logo.png", [System.Drawing.Imaging.ImageFormat]::Png)
$img.Save("frontend/assets/logo.png", [System.Drawing.Imaging.ImageFormat]::Png)

# 3. Create square crop (682x682 centered horizontally)
$size = $img.Height
$cropX = [int](($img.Width - $size) / 2)
$cropRect = New-Object System.Drawing.Rectangle($cropX, 0, $size, $size)
$squareBmp = New-Object System.Drawing.Bitmap($size, $size)
$g = [System.Drawing.Graphics]::FromImage($squareBmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$destRect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
$g.DrawImage($img, $destRect, $cropRect, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()

$squareBmp.Save("frontend/logo-square.png", [System.Drawing.Imaging.ImageFormat]::Png)
$squareBmp.Save("frontend/assets/logo-square.png", [System.Drawing.Imaging.ImageFormat]::Png)

# 4. Generate high-res favicon (128x128, 64x64, 32x32)
$favBmp128 = New-Object System.Drawing.Bitmap(128, 128)
$g128 = [System.Drawing.Graphics]::FromImage($favBmp128)
$g128.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g128.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g128.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g128.DrawImage($squareBmp, 0, 0, 128, 128)
$g128.Dispose()

$favBmp128.Save("frontend/favicon-128.png", [System.Drawing.Imaging.ImageFormat]::Png)

$favBmp64 = New-Object System.Drawing.Bitmap(64, 64)
$g64 = [System.Drawing.Graphics]::FromImage($favBmp64)
$g64.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g64.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g64.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g64.DrawImage($squareBmp, 0, 0, 64, 64)
$g64.Dispose()

$favBmp64.Save("frontend/favicon.png", [System.Drawing.Imaging.ImageFormat]::Png)
$favBmp64.Save("frontend/assets/favicon.png", [System.Drawing.Imaging.ImageFormat]::Png)
$favBmp64.Save("favicon.png", [System.Drawing.Imaging.ImageFormat]::Png)

# Save ICO
$hIcon = $favBmp64.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)
$fs = New-Object System.IO.FileStream("frontend/favicon.ico", [System.IO.FileMode]::Create)
$icon.Save($fs)
$fs.Close()

Copy-Item "frontend/favicon.ico" -Destination "frontend/assets/favicon.ico" -Force
Copy-Item "frontend/favicon.ico" -Destination "favicon.ico" -Force

$img.Dispose()
$squareBmp.Dispose()
$favBmp128.Dispose()
$favBmp64.Dispose()

Write-Host "SUCCESS: Generated all logo and favicon assets!"


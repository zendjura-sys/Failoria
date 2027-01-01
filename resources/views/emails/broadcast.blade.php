<!doctype html>
<html lang="uk">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $subject }}</title>
</head>
<body style="margin:0;padding:24px;background:#eef3fb;color:#131a45;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;">
        <tr>
            <td style="padding:24px;background:#0d1338;">
                <img src="{{ rtrim($siteUrl, '/') }}/art/w/icon-192.png" width="48" height="48" alt="Failoria" style="display:block;border:0;border-radius:10px;">
                <h1 style="margin:16px 0 0;font-size:24px;line-height:1.25;color:#ffffff;font-weight:700;">{{ $subject }}</h1>
            </td>
        </tr>
        <tr>
            <td style="padding:24px;font-size:15px;line-height:1.65;color:#131a45;">
                @if (! empty($recipientName))
                    <p style="margin:0 0 14px;color:#4b567f;">{{ $recipientName }},</p>
                @endif
                <div style="white-space:pre-line;">{{ $bodyText }}</div>
            </td>
        </tr>
        <tr>
            <td style="padding:16px 24px;background:#e3ecf9;font-size:12px;color:#4b567f;">
                <div>{{ $siteName }} · <a href="{{ $siteUrl }}" style="color:#1557bd;text-decoration:none;">{{ $siteUrl }}</a></div>
                @if (! empty($unsubscribeUrl))
                    <div style="margin-top:8px;">
                        <a href="{{ $unsubscribeUrl }}" style="color:#4b567f;text-decoration:underline;">Відписатися від розсилки / Unsubscribe</a>
                    </div>
                @endif
            </td>
        </tr>
    </table>
</body>
</html>

# Gluetun + qBittorrent Docker Compose Example

[Gluetun](https://github.com/qdm12/gluetun) is a VPN client container with
support for many providers. This example also uses
[linuxserver/qbittorrent](https://docs.linuxserver.io/images/docker-qbittorrent).

> [!IMPORTANT]
>
> This is just a starting point! You will need to
> [customize](/docs/compose-setups.md) it to your needs.

```yaml
services:
  gluetun:
    image: qmcgaw/gluetun:latest
    cap_add:
      - NET_ADMIN
    devices:
      - /dev/net/tun:/dev/net/tun
    ports:
      - "8080:8080" # qBittorrent Web UI port
    environment:
      VPN_SERVICE_PROVIDER: "your-vpn-provider"
      HTTPPROXY: "on" # turn on Gluetun's HTTP proxy, default port is 8888
      FIREWALL_VPN_INPUT_PORTS: "6881" # qBittorrent torrent
      # more is needed here -- see Gluetun documentation
      # https://github.com/qdm12/gluetun-wiki
      # https://github.com/qdm12/gluetun-wiki/tree/latest/setup/providers
    restart: unless-stopped

  qbittorrent:
    image: lscr.io/linuxserver/qbittorrent:latest
    network_mode: "service:gluetun"
    depends_on:
      gluetun:
        condition: service_healthy # wait for the VPN tunnel before attaching
        restart: true # restart qBittorrent after Compose restarts Gluetun
    environment:
      TZ: Etc/UTC # Set to your timezone for localization
      WEBUI_PORT: 8080
      TORRENTING_PORT: 6881
    restart: unless-stopped

  mousehole:
    image: tmmrtn/mousehole:latest
    ports:
      - "5010:5010" # Mousehole web UI port
    depends_on:
      gluetun:
        condition: service_healthy # wait for the VPN tunnel before starting
    environment:
      TZ: Etc/UTC # Set to your timezone for localization
      HTTPS_PROXY: http://gluetun:8888
      MOUSEHOLE_AUTH_PASSWORD: replace-with-a-long-random-password
    volumes:
      # persist cookie data across container restarts
      - "mousehole:/var/lib/mousehole"
    restart: unless-stopped

volumes:
  mousehole:
```

> [!NOTE]
>
> In this example, Mousehole uses
> [Gluetun's HTTP proxy](https://github.com/qdm12/gluetun-wiki/blob/latest/setup/options/http-proxy.md)
> while qBittorrent shares Gluetun's network. The HTTP proxy is slightly more
> fault-tolerant than network sharing because the Mousehole container is no
> longer dependent on a specific Gluetun container.
>
> If you wish to have Mousehole also share Gluetun's network, you can set its
> `network_mode` to `service:gluetun` similar to qBittorrent, open port `5010`
> on the Gluetun container, and remove the proxy configuration environment
> variables.

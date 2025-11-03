flowchart TD
    U[User]
    U --> AB[Auth Buttons]
    AB --> SAC[Supabase Auth Client]
    SAC --> EAM[Express Auth Middleware]
    EAM --> DA[Dashboard API]
    DA --> ORM[Drizzle ORM]
    ORM --> DB[Supabase PostgreSQL]
    EAM --> PIA[Payment Invoice API]
    PIA --> PS[Payment Service]
    PS --> XA[Xendit API]
    XA --> WA[Webhook API]
    WA --> PS
    PInv[Public Invitation API]
    PInv --> CH{Cache Hit}
    CH -->|Yes| RC[Redis Cache]
    RC --> PInv
    CH -->|No| ORM
    ORM --> DB
    DB --> SC[Set Cache]
    SC --> PInv
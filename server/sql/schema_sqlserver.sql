-- Section 4.2 & 5.1: Microsoft SQL Server 2022 Cloud Master Schema for AI Cameras
CREATE TABLE dbo.AiCameras (
    camera_id VARCHAR(36) NOT NULL PRIMARY KEY,
    latitude FLOAT NOT NULL,
    longitude FLOAT NOT NULL,
    geo_location GEOGRAPHY PERSISTED AS (geography::Point(latitude, longitude, 4326)),
    bearing_angle FLOAT NOT NULL CHECK (bearing_angle >= 0.0 AND bearing_angle <= 360.0),
    camera_type TINYINT NOT NULL CHECK (camera_type IN (1, 2, 3)),
    speed_limit_moto INT NOT NULL,
    speed_limit_car INT NOT NULL,
    road_name NVARCHAR(150) NOT NULL,
    is_verified BIT NOT NULL DEFAULT 0,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

CREATE SPATIAL INDEX IX_AiCameras_GeoLocation
ON dbo.AiCameras(geo_location)
USING GEOGRAPHY_AUTO_GRID;
GO

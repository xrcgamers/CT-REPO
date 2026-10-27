// CARETAKE_PRODUCTION_RUNTIME_HARDENING_V1
import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AutocompleteLocationDto, ResolvePlaceDto, ReverseGeocodeDto } from './dto';

@Injectable()
export class ClientLocationService {
  constructor(private readonly config: ConfigService) {}

  private optionalKey() {
    return (
      this.config.get<string>(
        'GOOGLE_MAPS_SERVER_API_KEY',
      ) ??
      this.config.get<string>(
        'GOOGLE_MAPS_API_KEY',
      ) ??
      ''
    ).trim();
  }

  private key() {
    const value =
      this.optionalKey();

    if (!value) {
      throw new ServiceUnavailableException(
        'Google location search is not configured',
      );
    }

    return value;
  }

  private async google(url: string, init: RequestInit) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      if (!response.ok) throw new BadGatewayException(`Google location request failed (${response.status})`);
      return await response.json();
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ServiceUnavailableException('Google location request timed out');
      }
      throw new BadGatewayException('Google location request failed');
    } finally {
      clearTimeout(timeout);
    }
  }

  async autocomplete(_userId: string, dto: AutocompleteLocationDto) {
    const body = await this.google('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.key(),
        'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text',
      },
      body: JSON.stringify({
        input: dto.input.trim(),
        sessionToken: dto.sessionToken,
        regionCode: 'ug',
        ...(dto.latitude !== undefined && dto.longitude !== undefined
          ? { locationBias: { circle: { center: { latitude: dto.latitude, longitude: dto.longitude }, radius: 50000 } } }
          : {}),
      }),
    });

    return {
      success: true,
      data: (body.suggestions ?? []).flatMap((item: any) => {
        const p = item.placePrediction;
        return p?.placeId && p?.text?.text ? [{ placeId: p.placeId, text: p.text.text }] : [];
      }),
    };
  }

  async resolve(_userId: string, dto: ResolvePlaceDto) {
    // Place Details (New) terminates the autocomplete session. Google documents
    // sessionToken as a query parameter on this GET request.
    const query = new URLSearchParams({ sessionToken: dto.sessionToken });
    const body = await this.google(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(dto.placeId)}?${query}`,
      {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': this.key(),
          'X-Goog-FieldMask': 'id,formattedAddress,location',
        },
      },
    );

    if (typeof body.location?.latitude !== 'number' || typeof body.location?.longitude !== 'number') {
      throw new BadGatewayException('Selected place has no usable location');
    }

    return {
      success: true,
      data: {
        placeId: body.id ?? dto.placeId,
        address: body.formattedAddress ?? 'Selected location',
        latitude: body.location.latitude,
        longitude: body.location.longitude,
      },
    };
  }

  async reverseGeocode(
    _userId: string,
    dto: ReverseGeocodeDto,
  ) {
    const fallback = {
      success: true as const,
      data: {
        latitude:
          dto.latitude,
        longitude:
          dto.longitude,
        address:
          'Current location',
        placeId:
          null as string | null,
      },
    };

    /*
     * Current-device location must remain usable even when Google
     * geocoding is not configured or temporarily unavailable.
     * Search/Place Details still require Google; reverse geocoding is
     * presentation enrichment only and must not block a booking.
     */
    if (!this.optionalKey()) {
      return fallback;
    }

    try {
      const body =
        await this.google(
          `https://geocode.googleapis.com/v4/geocode/location/${dto.latitude},${dto.longitude}`,
          {
            method: 'GET',
            headers: {
              'X-Goog-Api-Key':
                this.key(),
              'X-Goog-FieldMask':
                'results.formattedAddress,results.placeId',
            },
          },
        );

      const first =
        body.results?.[0];

      return {
        success: true,
        data: {
          latitude:
            dto.latitude,
          longitude:
            dto.longitude,
          address:
            first?.formattedAddress ??
            'Current location',
          placeId:
            first?.placeId ??
            null,
        },
      };
    } catch (
      error
    ) {
      if (
        error instanceof
          BadGatewayException ||
        error instanceof
          ServiceUnavailableException
      ) {
        return fallback;
      }

      throw error;
    }
  }
}

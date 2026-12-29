import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/auth.guard.js';
import {
  PlaceAutocompleteQueryDto,
  PlaceDetailsQueryDto,
} from './dto/places.dto.js';
import {
  AvailabilitySlotsQueryDto,
  ExpertDetailQueryDto,
  ReviewsQueryDto,
  SearchExpertsQueryDto,
} from './dto/search-experts.dto.js';
import { ExpertsService } from './experts.service.js';
import { PlacesService } from './places.service.js';

@Public()
@Controller('experts')
export class ExpertsController {
  constructor(
    private readonly expertsService: ExpertsService,
    private readonly placesService: PlacesService,
  ) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  searchExperts(@Query() query: SearchExpertsQueryDto) {
    return this.expertsService.searchExperts(query);
  }

  @Get('places/autocomplete')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  autocompletePlaces(@Query() query: PlaceAutocompleteQueryDto) {
    return this.placesService.autocomplete(query.input, query.sessionToken);
  }

  @Get('places/details')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  getPlaceDetails(@Query() query: PlaceDetailsQueryDto) {
    return this.placesService.details(query.placeId, query.sessionToken);
  }

  @Get(':id')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  getExpertDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ExpertDetailQueryDto,
  ) {
    return this.expertsService.getExpertDetail(id, query);
  }

  @Get(':id/availability-slots')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  getAvailabilitySlots(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: AvailabilitySlotsQueryDto,
  ) {
    return this.expertsService.getAvailabilitySlots(id, query);
  }

  @Get(':id/reviews')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  getExpertReviews(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReviewsQueryDto,
  ) {
    return this.expertsService.getExpertReviews(id, query);
  }
}
